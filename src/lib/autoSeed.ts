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
    path.resolve(__dirname, '../../foods_import_365.json'),
    path.resolve(process.cwd(), 'foods_import_365.json'),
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
  if (foodCount === 0) {
    console.log('🌱 [Auto-Seed] Database đang trống, bắt đầu tự động nạp 365 món ăn...');
    await prisma.food.createMany({
      data: mappedFoods,
      skipDuplicates: true,
    });
    const finalCount = await prisma.food.count();
    console.log(`🎉 [Auto-Seed] Đã nạp mới thành công ${finalCount} món ăn vào PostgreSQL!`);
    return;
  }

  // Kiểm tra mốc phiên bản dữ liệu trên food_365 để chỉ đồng bộ 1 lần khi nâng cấp bộ seed,
  // KHÔNG ghi đè các món ăn khác mà Admin đã chỉnh sửa thủ công qua PUT /api/foods/:id khi server khởi động lại!
  const expectedSentinel = mappedFoods[mappedFoods.length - 1];
  const currentSentinel = expectedSentinel
    ? await prisma.food.findUnique({
        where: { id: expectedSentinel.id },
        select: { imageUrl: true },
      })
    : null;

  if (foodCount >= mappedFoods.length && currentSentinel?.imageUrl === expectedSentinel?.imageUrl) {
    console.log(`📦 Database đã đồng bộ chuẩn ${foodCount} món ăn (giữ nguyên chỉnh sửa của Admin).`);
    return;
  }

  console.log('🔄 [Auto-Seed] Đang nâng cấp đồng bộ 365 món ăn từ foods_import_365.json vào PostgreSQL...');
  const chunkSize = 50;
  for (let i = 0; i < mappedFoods.length; i += chunkSize) {
    const chunk = mappedFoods.slice(i, i + chunkSize);
    await prisma.$transaction(
      chunk.map((food) =>
        prisma.food.upsert({
          where: { id: food.id },
          update: food,
          create: food,
        })
      )
    );
  }

  const finalCount = await prisma.food.count();
  console.log(`🎉 [Auto-Seed] Đã đồng bộ thành công ${finalCount} món ăn vào PostgreSQL!`);
}
