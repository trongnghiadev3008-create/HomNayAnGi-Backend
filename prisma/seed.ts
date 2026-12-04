import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';

dotenv.config();

const prisma = new PrismaClient();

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
    path.resolve(__dirname, './foods_exact_365.json'),
    path.resolve(process.cwd(), 'prisma/foods_exact_365.json'),
    path.resolve(__dirname, '../foods_import_365.json'),
    path.resolve(process.cwd(), 'foods_import_365.json'),
    path.resolve(__dirname, '../foods.json'),
    path.resolve(__dirname, './foods.json'),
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

async function main() {
  console.log('🌱 Bắt đầu khởi tạo dữ liệu (Seed Database)...');

  // 1. Đảm bảo tài khoản Admin mặc định tồn tại (không ghi đè nếu đã tồn tại)
  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@homnayangi.vn').toLowerCase().trim();
  const adminPassword = process.env.ADMIN_PASSWORD || 'Admin@123';

  const existingAdmin = await prisma.user.findUnique({ where: { email: adminEmail } });
  if (!existingAdmin) {
    const passwordHash = await bcrypt.hash(adminPassword, 10);
    const adminUser = await prisma.user.create({
      data: {
        email: adminEmail,
        passwordHash,
        name: 'Quản Trị Viên Hôm Nay Ăn Gì',
        role: 'ADMIN',
      },
    });
    console.log(`✅ Đã khởi tạo tài khoản Admin: ${adminUser.email}`);
  } else {
    console.log(`✅ Tài khoản Admin đã tồn tại: ${existingAdmin.email}`);
  }

  // 2. Chỉ nạp dữ liệu từ foods_exact_365.json khi bảng Food đang rỗng (count === 0)
  const existingFoodCount = await prisma.food.count();
  if (existingFoodCount > 0) {
    console.log(
      `📦 Bảng Food hiện đã có ${existingFoodCount} món ăn — bỏ qua seed để không ghi đè dữ liệu hiện hành trên Database.`
    );
    return;
  }

  const foodsJsonPath = resolveFoodsJsonPath();
  const rawContent = fs.readFileSync(foodsJsonPath, 'utf-8');
  const rawFoods: RawFoodItem[] = JSON.parse(rawContent);

  console.log(`📦 Đọc thành công ${rawFoods.length} món ăn từ ${foodsJsonPath}`);

  const normalizeMainGroup = (raw?: string) => {
    const t = (raw || '').trim();
    if (!t) return 'Bữa chính';
    const u = t.toUpperCase();
    if (u === 'ĂN TRƯA' || u === 'AN TRUA' || u === 'LUNCH' || u === 'MAIN') {
      return 'Bữa chính';
    }
    return t;
  };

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

  const totalFoodsInDb = await prisma.food.count();
  console.log(`🎉 Hoàn tất nạp mới ${totalFoodsInDb} món ăn vào Database!`);
}

main()
  .catch((error) => {
    console.error('❌ Lỗi khi seed dữ liệu:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
