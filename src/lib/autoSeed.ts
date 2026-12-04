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
    path.resolve(__dirname, '../../foods_import_365.json'),
    path.resolve(process.cwd(), 'foods_import_365.json'),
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

/**
 * Tự động khởi tạo dữ liệu ban đầu khi khởi động server:
 * - Đảm bảo tài khoản Admin mặc định tồn tại (chỉ tạo nếu chưa có).
 * - CHỈ nạp 365 món ăn khi bảng `Food` hoàn toàn rỗng (`await prisma.food.count() === 0`).
 * - TUYỆT ĐỐI KHÔNG dùng `upsert` ghi đè dữ liệu mỗi lần Render khởi động lại,
 *   nhằm bảo toàn 100% mọi chỉnh sửa món ăn / hình ảnh từ Web Admin.
 */
export async function autoSeed(): Promise<void> {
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

  // 2. Chỉ nạp dữ liệu món ăn KHI VÀ CHỈ KHI bảng Food đang rỗng
  const foodCount = await prisma.food.count();
  if (foodCount > 0) {
    console.log(
      `📦 [Auto-Seed] Bảng Food hiện đã có ${foodCount} món ăn — bỏ qua autoSeed để giữ nguyên dữ liệu trên Database.`
    );
    return;
  }

  console.log('🌱 [Auto-Seed] Bảng Food đang rỗng (count === 0), bắt đầu nạp 365 món ăn mặc định...');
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
  console.log(`🎉 [Auto-Seed] Đã nạp mới thành công ${finalCount} món ăn vào PostgreSQL!`);
}

export const ensureDatabaseSeeded = autoSeed;
