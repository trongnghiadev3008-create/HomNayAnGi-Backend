import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import { prisma } from './prisma';

interface RawRestaurant {
  name?: string;
  address?: string;
  lat?: number;
  lng?: number;
}

interface RawFoodItem {
  id: string;
  name: string;
  price: number;
  mainGroup: string;
  subCategory: string;
  rarity: string;
  isVegetarian?: boolean;
  rating?: number;
  imageUrl?: string;
  description?: string;
  restaurantName?: string;
  restaurantAddress?: string;
  lat?: number;
  lng?: number;
  restaurant?: RawRestaurant;
}

function resolveFoodsJsonPath(): string {
  const candidates = [
    path.resolve(__dirname, '../../prisma/foods_exact_365.json'),
    path.resolve(process.cwd(), 'prisma/foods_exact_365.json'),
    path.resolve(__dirname, '../../foods.json'),
    path.resolve(process.cwd(), 'foods.json'),
    path.resolve(process.cwd(), 'prisma/foods.json'),
  ];

  for (const filePath of candidates) {
    if (fs.existsSync(filePath)) {
      return filePath;
    }
  }

  throw new Error(
    `Không tìm thấy file dữ liệu món ăn (prisma/foods_exact_365.json hoặc foods.json). Đã kiểm tra tại: ${candidates.join(', ')}`
  );
}

function normalizeMainGroup(raw?: string): string {
  const t = (raw || '').trim();
  if (!t) return 'Bữa chính';
  const u = t.toUpperCase();
  if (u === 'ĂN TRƯA' || u === 'AN TRUA' || u === 'LUNCH' || u === 'MAIN') {
    return 'Bữa chính';
  }
  return t;
}

export async function ensureDatabaseSeeded(): Promise<void> {
  // 1. Đảm bảo tài khoản Admin mặc định luôn tồn tại
  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@homnayangi.vn').toLowerCase().trim();
  const adminPassword = process.env.ADMIN_PASSWORD || 'Admin@123';

  const existingAdmin = await prisma.user.findUnique({ where: { email: adminEmail } });
  if (!existingAdmin) {
    const passwordHash = await bcrypt.hash(adminPassword, 10);
    await prisma.user.create({
      data: {
        email: adminEmail,
        passwordHash,
        name: 'Quản Trị Viên Hôm Nay Ăn Gì',
        role: 'ADMIN',
      },
    });
    console.log(`✅ [Auto-Seed] Đã tạo tài khoản Admin mặc định: ${adminEmail}`);
  }

  // 2. Kiểm tra dữ liệu bảng Food: nếu trống hoặc vẫn đang lưu bộ link ảnh cũ thì làm sạch & nạp mới 365 món chuẩn 1-1
  const foodsJsonPath = resolveFoodsJsonPath();
  const rawFoods: RawFoodItem[] = JSON.parse(fs.readFileSync(foodsJsonPath, 'utf-8'));

  const mappedFoods = rawFoods.map((item, idx) => ({
    id: item.id || `food_${String(idx + 1).padStart(3, '0')}`,
    name: item.name,
    price: Number(item.price) || 0,
    mainGroup: normalizeMainGroup(item.mainGroup),
    subCategory: item.subCategory || 'Khác',
    rarity: (item.rarity || 'THƯỜNG').toUpperCase().trim(),
    isVegetarian: Boolean(item.isVegetarian),
    rating: Number(item.rating ?? 4.8),
    imageUrl: item.imageUrl || '',
    description: item.description || '',
    restaurantName: item.restaurantName ?? item.restaurant?.name ?? 'Quán Ngon Sài Gòn',
    restaurantAddress: item.restaurantAddress ?? item.restaurant?.address ?? 'TP. Hồ Chí Minh',
    lat: Number(item.lat ?? item.restaurant?.lat ?? 10.7769),
    lng: Number(item.lng ?? item.restaurant?.lng ?? 106.7009),
  }));

  const foodCount = await prisma.food.count();
  if (foodCount > 0) {
    const sampleChecks = await prisma.food.findMany({
      where: { id: { in: ['food_001', 'food_005', 'food_006', 'food_009', 'food_010'] } },
      select: { id: true, imageUrl: true },
    });
    const expectedById = new Map(mappedFoods.map((f) => [f.id, f.imageUrl]));
    const allSamplesMatch =
      foodCount >= mappedFoods.length &&
      sampleChecks.length === 5 &&
      sampleChecks.every((s) => s.imageUrl === expectedById.get(s.id));

    if (allSamplesMatch) {
      console.log(`📦 Database đã đồng bộ chuẩn ${foodCount} món ăn (1-1 exact images).`);
      return;
    }

    console.log(
      '🔄 [Auto-Seed] Phát hiện dữ liệu ảnh cũ chưa khớp bộ 365 món 1-1 mới, đang làm sạch bảng Food và nạp lại...'
    );
    await prisma.food.deleteMany({});
  } else {
    console.log('🌱 [Auto-Seed] Database đang trống, bắt đầu tự động nạp 365 món ăn...');
  }

  await prisma.food.createMany({
    data: mappedFoods,
    skipDuplicates: true,
  });

  const finalCount = await prisma.food.count();
  console.log(`🎉 [Auto-Seed] Đã nạp mới thành công ${finalCount} món ăn (1-1 exact images) vào PostgreSQL!`);
}
