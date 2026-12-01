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
    `Không tìm thấy file foods.json. Đã kiểm tra tại: ${candidates.join(', ')}`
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

  // 2. Nếu database chưa có món ăn nào, tự động nạp đủ 365 món từ foods.json
  const foodCount = await prisma.food.count();
  if (foodCount > 0) {
    console.log(`📦 Database hiện có ${foodCount} món ăn (bỏ qua auto-seed).`);
    return;
  }

  console.log('🌱 [Auto-Seed] Database đang trống, bắt đầu tự động nạp 365 món ăn...');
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

  await prisma.food.createMany({
    data: mappedFoods,
    skipDuplicates: true,
  });

  const finalCount = await prisma.food.count();
  console.log(`🎉 [Auto-Seed] Đã nạp thành công ${finalCount} món ăn vào PostgreSQL!`);
}
