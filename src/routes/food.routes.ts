import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import {
  optionalVerifyToken,
  requireAdmin,
  verifyToken,
} from '../middlewares/auth.middleware';
import {
  formatFood,
  MAIN_MEAL_LABEL,
  normalizeMainGroup,
  normalizeVietnameseText,
} from '../utils/foodMapper';
import { spinGachaFood } from '../utils/gacha';

const router = Router();

/**
 * Chấp nhận mọi URL ảnh bắt đầu bằng http://, https://, data:image/ hoặc chuỗi rỗng ""
 * Không giới hạn độ dài hay bắt buộc đuôi .jpg để tránh chặn link CDN / query params
 */
const flexibleImageUrlSchema = z
  .string()
  .trim()
  .refine(
    (val) => val === '' || /^https?:\/\/\S+/i.test(val) || /^data:image\//i.test(val),
    'imageUrl phải bắt đầu bằng http:// hoặc https://'
  );

function parseBooleanInput(value: unknown): boolean | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  const normalized = String(value).toLowerCase().trim();
  if (normalized === 'true' || normalized === '1' || normalized === 'yes') return true;
  if (normalized === 'false' || normalized === '0' || normalized === 'no') return false;
  return undefined;
}

function parseOptionalNumber(value: unknown): number | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  const cleaned = typeof value === 'string' ? value.replace(/,/g, '').trim() : value;
  if (cleaned === '') return undefined;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : undefined;
}

/**
 * Chuẩn hóa linh hoạt tên trường từ Web Admin / File JSON Import:
 * Hỗ trợ đồng thời camelCase (imageUrl, mainGroup, subCategory...) và snake_case / alias (image_url, image, category...)
 */
function normalizeIncomingFoodBody(rawInput: unknown): Record<string, unknown> {
  if (!rawInput || typeof rawInput !== 'object' || Array.isArray(rawInput)) {
    return {};
  }
  const raw = rawInput as Record<string, any>;
  const nestedRest =
    raw.restaurant && typeof raw.restaurant === 'object' ? (raw.restaurant as Record<string, any>) : undefined;

  const out: Record<string, unknown> = {};

  if (raw.id !== undefined && raw.id !== null && String(raw.id).trim() !== '') {
    out.id = String(raw.id).trim();
  }

  const rawName = raw.name ?? raw.foodName ?? raw.title;
  if (rawName !== undefined && rawName !== null) {
    out.name = String(rawName).trim();
  }

  const parsedPrice = parseOptionalNumber(raw.price);
  if (parsedPrice !== undefined) {
    out.price = Math.max(0, Math.round(parsedPrice));
  }

  const rawGroup = raw.mainGroup ?? raw.main_group ?? raw.category ?? raw.group;
  if (rawGroup !== undefined && rawGroup !== null && String(rawGroup).trim() !== '') {
    out.mainGroup = normalizeMainGroup(String(rawGroup));
  }

  const rawSub = raw.subCategory ?? raw.sub_category ?? raw.subcategory;
  if (rawSub !== undefined && rawSub !== null && String(rawSub).trim() !== '') {
    out.subCategory = String(rawSub).trim();
  }

  if (raw.rarity !== undefined && raw.rarity !== null && String(raw.rarity).trim() !== '') {
    out.rarity = String(raw.rarity).trim().toUpperCase();
  }

  const rawVeg = parseBooleanInput(raw.isVegetarian ?? raw.is_vegetarian ?? raw.vegetarian);
  if (rawVeg !== undefined) {
    out.isVegetarian = rawVeg;
  }

  const parsedRating = parseOptionalNumber(raw.rating);
  if (parsedRating !== undefined) {
    out.rating = Math.min(5, Math.max(0, parsedRating));
  }

  const rawImg =
    raw.imageUrl ??
    raw.image_url ??
    raw.image ??
    raw.img ??
    raw.photoUrl ??
    raw.photo_url ??
    raw.thumbnail;
  if (rawImg !== undefined) {
    out.imageUrl = rawImg === null ? '' : String(rawImg).trim();
  }

  if (raw.description !== undefined) {
    out.description = raw.description === null ? '' : String(raw.description).trim();
  }

  const rawRestName = raw.restaurantName ?? raw.restaurant_name ?? nestedRest?.name;
  if (rawRestName !== undefined && rawRestName !== null) {
    const trimmed = String(rawRestName).trim();
    if (trimmed !== '') out.restaurantName = trimmed;
  }

  const rawRestAddr = raw.restaurantAddress ?? raw.restaurant_address ?? nestedRest?.address;
  if (rawRestAddr !== undefined && rawRestAddr !== null) {
    const trimmed = String(rawRestAddr).trim();
    if (trimmed !== '') out.restaurantAddress = trimmed;
  }

  const parsedLat = parseOptionalNumber(raw.lat ?? raw.latitude ?? nestedRest?.lat);
  if (parsedLat !== undefined) {
    out.lat = parsedLat;
  }

  const parsedLng = parseOptionalNumber(raw.lng ?? raw.longitude ?? nestedRest?.lng);
  if (parsedLng !== undefined) {
    out.lng = parsedLng;
  }

  return out;
}

const createFoodSchema = z.object({
  id: z.string().trim().min(1).optional(),
  name: z.string().trim().min(1, 'Tên món ăn không được để trống'),
  price: z.number().int().nonnegative('Giá món ăn phải >= 0').default(0),
  mainGroup: z.string().trim().min(1).default(MAIN_MEAL_LABEL),
  subCategory: z.string().trim().min(1).default('Khác'),
  rarity: z.string().trim().default('THƯỜNG').transform((v) => v.toUpperCase()),
  isVegetarian: z.boolean().default(false),
  rating: z.number().min(0).max(5).default(4.8),
  imageUrl: flexibleImageUrlSchema.default(''),
  description: z.string().trim().default(''),
  restaurantName: z.string().trim().default('Quán Ngon Sài Gòn'),
  restaurantAddress: z.string().trim().default('TP. Hồ Chí Minh'),
  lat: z.number().default(10.7769),
  lng: z.number().default(106.7009),
});

/**
 * Schema riêng cho PUT/PATCH: TUYỆT ĐỐI KHÔNG dùng .default(...) để tránh ghi đè mất dữ liệu cũ
 * khi Web Admin chỉ gửi lên các trường cần sửa!
 */
const updateFoodSchema = z.object({
  name: z.string().trim().min(1, 'Tên món ăn không được để trống').optional(),
  price: z.number().int().nonnegative('Giá món ăn phải >= 0').optional(),
  mainGroup: z.string().trim().min(1).optional(),
  subCategory: z.string().trim().min(1).optional(),
  rarity: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .optional(),
  isVegetarian: z.boolean().optional(),
  rating: z.number().min(0).max(5).optional(),
  imageUrl: flexibleImageUrlSchema.optional(),
  description: z.string().trim().optional(),
  restaurantName: z.string().trim().optional(),
  restaurantAddress: z.string().trim().optional(),
  lat: z.number().optional(),
  lng: z.number().optional(),
});

const spinRequestSchema = z.object({
  foodId: z.string().trim().min(1).optional(),
  historyId: z.string().trim().min(1).optional(),
  timestampMillis: z.coerce.number().int().positive().optional(),
  mainGroup: z.string().trim().optional(),
  subCategory: z.string().trim().optional(),
  rarity: z.string().trim().optional(),
  isVegetarian: z.boolean().optional(),
  maxPrice: z.coerce.number().int().positive().optional().nullable(),
  excludeIds: z.array(z.string()).optional(),
});

async function bulkImportFoods(rawItems: unknown[]) {
  const parsedItems = rawItems.map((raw, idx) => {
    const normalized = normalizeIncomingFoodBody(raw);
    const parsed = createFoodSchema.parse(normalized);
    return {
      id: parsed.id || `food_${String(idx + 1).padStart(3, '0')}`,
      name: parsed.name,
      price: parsed.price,
      mainGroup: normalizeMainGroup(parsed.mainGroup),
      subCategory: parsed.subCategory,
      rarity: parsed.rarity,
      isVegetarian: parsed.isVegetarian,
      rating: parsed.rating,
      imageUrl: parsed.imageUrl,
      description: parsed.description,
      restaurantName: parsed.restaurantName,
      restaurantAddress: parsed.restaurantAddress,
      lat: parsed.lat,
      lng: parsed.lng,
    };
  });

  const chunkSize = 50;
  for (let i = 0; i < parsedItems.length; i += chunkSize) {
    const chunk = parsedItems.slice(i, i + chunkSize);
    await prisma.$transaction(
      chunk.map((item) =>
        prisma.food.upsert({
          where: { id: item.id },
          update: item,
          create: item,
        })
      )
    );
  }

  return parsedItems.length;
}

/**
 * GET /api/foods
 * Hỗ trợ lọc theo: mainGroup (hoặc category), subCategory, rarity, isVegetarian, maxPrice, search
 */
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const mainGroupParam = (req.query.mainGroup ?? req.query.category) as string | undefined;
    const { subCategory, rarity, isVegetarian, maxPrice, search } = req.query;

    const where: Prisma.FoodWhereInput = {};

    if (typeof mainGroupParam === 'string' && mainGroupParam.trim()) {
      const normalizedGroup = normalizeMainGroup(mainGroupParam);
      where.mainGroup =
        normalizedGroup === MAIN_MEAL_LABEL
          ? { in: [MAIN_MEAL_LABEL, 'Ăn trưa', 'LUNCH', 'MAIN'] }
          : normalizedGroup;
    }

    if (typeof subCategory === 'string' && subCategory.trim()) {
      where.subCategory = subCategory.trim();
    }

    if (typeof rarity === 'string' && rarity.trim()) {
      where.rarity = rarity.trim().toUpperCase();
    }

    const parsedVeg = parseBooleanInput(isVegetarian);
    if (parsedVeg !== undefined) {
      where.isVegetarian = parsedVeg;
    }

    if (maxPrice !== undefined && maxPrice !== '') {
      const parsedMaxPrice = Number(maxPrice);
      if (!Number.isNaN(parsedMaxPrice) && parsedMaxPrice >= 0) {
        where.price = { lte: Math.floor(parsedMaxPrice) };
      }
    }

    let foods = await prisma.food.findMany({
      where,
      orderBy: { id: 'asc' },
    });

    if (typeof search === 'string' && search.trim()) {
      const keyword = normalizeVietnameseText(search);
      foods = foods.filter((food) => {
        const searchable = normalizeVietnameseText(
          `${food.name} ${food.subCategory} ${food.mainGroup} ${food.description} ${food.restaurantName} ${food.restaurantAddress}`
        );
        return searchable.includes(keyword);
      });
    }

    res.json({
      success: true,
      total: foods.length,
      data: foods.map(formatFood),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/foods/spin
 */
router.post(
  '/spin',
  optionalVerifyToken,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const filters = spinRequestSchema.parse({
        ...req.query,
        ...req.body,
        isVegetarian: parseBooleanInput(req.body?.isVegetarian ?? req.query.isVegetarian),
      });

      let winnerFood = filters.foodId
        ? await prisma.food.findUnique({ where: { id: filters.foodId } })
        : null;

      let rolledRarity = winnerFood?.rarity ?? 'THƯỜNG';
      let effectiveDropRatePercent = 100;
      let poolSize = 1;
      let rarityBreakdown: Array<{
        rarity: string;
        itemCount: number;
        weight: number;
        probabilityPercent: number;
      }> = winnerFood
        ? [
            {
              rarity: winnerFood.rarity,
              itemCount: 1,
              weight: 100,
              probabilityPercent: 100,
            },
          ]
        : [];

      if (!winnerFood) {
        const where: Prisma.FoodWhereInput = {};

        if (filters.mainGroup) {
          const normalizedGroup = normalizeMainGroup(filters.mainGroup);
          where.mainGroup =
            normalizedGroup === MAIN_MEAL_LABEL
              ? { in: [MAIN_MEAL_LABEL, 'Ăn trưa', 'LUNCH', 'MAIN'] }
              : normalizedGroup;
        }
        if (filters.subCategory) {
          where.subCategory = filters.subCategory;
        }
        if (filters.rarity) {
          where.rarity = filters.rarity.toUpperCase();
        }
        if (filters.isVegetarian !== undefined) {
          where.isVegetarian = filters.isVegetarian;
        }
        if (filters.maxPrice !== undefined && filters.maxPrice !== null) {
          where.price = { lte: filters.maxPrice };
        }
        if (filters.excludeIds && filters.excludeIds.length > 0) {
          where.id = { notIn: filters.excludeIds };
        }

        const candidates = await prisma.food.findMany({ where });

        if (candidates.length === 0) {
          res.status(404).json({
            success: false,
            message: 'Không tìm thấy món ăn nào phù hợp với bộ lọc hiện tại để quay thưởng.',
          });
          return;
        }

        const gachaResult = spinGachaFood(candidates);
        winnerFood = gachaResult.winner;
        rolledRarity = gachaResult.rolledRarity;
        effectiveDropRatePercent = gachaResult.effectiveDropRatePercent;
        poolSize = gachaResult.poolSize;
        rarityBreakdown = gachaResult.rarityBreakdown;
      }

      const formattedWinner = formatFood(winnerFood);

      let savedHistory: {
        id: string;
        foodId: string;
        timestampMillis: number;
      } | null = null;

      if (req.user?.userId) {
        const existingUser = await prisma.user.findUnique({
          where: { id: req.user.userId },
          select: { id: true },
        });

        if (existingUser) {
          const eventMillis = BigInt(filters.timestampMillis || Date.now());
          const deterministicId = filters.historyId
            ? `${existingUser.id}_${filters.historyId}`
            : undefined;

          const createdHistory = deterministicId
            ? await prisma.spinHistory.upsert({
                where: { id: deterministicId },
                update: {},
                create: {
                  id: deterministicId,
                  userId: existingUser.id,
                  foodId: winnerFood.id,
                  timestampMillis: eventMillis,
                },
              })
            : await prisma.spinHistory.create({
                data: {
                  userId: existingUser.id,
                  foodId: winnerFood.id,
                  timestampMillis: eventMillis,
                },
              });

          savedHistory = {
            id: createdHistory.id,
            foodId: createdHistory.foodId,
            timestampMillis: Number(createdHistory.timestampMillis),
          };
        }
      }

      res.json({
        success: true,
        message: `Chúc mừng! Bạn đã quay trúng món "${winnerFood.name}" (${rolledRarity})!`,
        food: formattedWinner,
        gacha: {
          rolledRarity,
          effectiveDropRatePercent,
          poolSize,
          rarityBreakdown,
        },
        history: savedHistory,
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/foods/import & POST /api/foods/bulk (Admin only)
 * Nhận mảng JSON (ví dụ từ foods_import_365.json) hoặc { foods | data | items: [...] } và upsert vào PostgreSQL
 */
const handleImportFoods = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const rawList = Array.isArray(req.body)
      ? req.body
      : Array.isArray(req.body?.foods)
        ? req.body.foods
        : Array.isArray(req.body?.data)
          ? req.body.data
          : Array.isArray(req.body?.items)
            ? req.body.items
            : null;

    if (!rawList || rawList.length === 0) {
      res.status(400).json({
        success: false,
        message: 'Dữ liệu Import phải là một mảng JSON chứa ít nhất 1 món ăn.',
      });
      return;
    }

    const importedCount = await bulkImportFoods(rawList);
    res.json({
      success: true,
      message: `Đã import / cập nhật thành công ${importedCount} món ăn vào PostgreSQL.`,
      importedCount,
    });
  } catch (err) {
    next(err);
  }
};

router.post('/import', verifyToken, requireAdmin, handleImportFoods);
router.put('/import', verifyToken, requireAdmin, handleImportFoods);
router.post('/bulk', verifyToken, requireAdmin, handleImportFoods);

/**
 * GET /api/foods/:id
 */
router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const food = await prisma.food.findUnique({
      where: { id: req.params.id },
    });

    if (!food) {
      res.status(404).json({
        success: false,
        message: 'Không tìm thấy món ăn.',
      });
      return;
    }

    res.json({
      success: true,
      data: formatFood(food),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/foods (Admin only)
 * Thêm món ăn mới (hoặc nếu gửi mảng JSON / ID đã tồn tại khi Import thì tự động upsert mượt mà)
 */
router.post(
  '/',
  verifyToken,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (Array.isArray(req.body)) {
        const importedCount = await bulkImportFoods(req.body);
        res.status(201).json({
          success: true,
          message: `Đã import thành công ${importedCount} món ăn.`,
          importedCount,
        });
        return;
      }

      const normalized = normalizeIncomingFoodBody(req.body);
      const payload = createFoodSchema.parse(normalized);
      const id = payload.id || `food_${crypto.randomUUID().slice(0, 8)}`;

      const data = {
        id,
        name: payload.name,
        price: payload.price,
        mainGroup: normalizeMainGroup(payload.mainGroup),
        subCategory: payload.subCategory,
        rarity: payload.rarity,
        isVegetarian: payload.isVegetarian,
        rating: payload.rating,
        imageUrl: payload.imageUrl,
        description: payload.description,
        restaurantName: payload.restaurantName,
        restaurantAddress: payload.restaurantAddress,
        lat: payload.lat,
        lng: payload.lng,
      };

      const saved = await prisma.food.upsert({
        where: { id },
        update: data,
        create: data,
      });

      res.status(201).json({
        success: true,
        message: 'Lưu món ăn thành công.',
        data: formatFood(saved),
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * PUT & PATCH /api/foods/:id (Admin only)
 * Cập nhật trực tiếp thông tin món ăn vào PostgreSQL (hỗ trợ mọi alias trường từ Web Admin)
 */
const handleUpdateFood = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const foodId = req.params.id;
    const existing = await prisma.food.findUnique({ where: { id: foodId } });

    if (!existing) {
      res.status(404).json({
        success: false,
        message: 'Không tìm thấy món ăn cần cập nhật.',
      });
      return;
    }

    const normalized = normalizeIncomingFoodBody(req.body);
    const payload = updateFoodSchema.parse(normalized);

    const updateData: Prisma.FoodUpdateInput = {
      ...(payload.name !== undefined && { name: payload.name }),
      ...(payload.price !== undefined && { price: payload.price }),
      ...(payload.mainGroup !== undefined && { mainGroup: normalizeMainGroup(payload.mainGroup) }),
      ...(payload.subCategory !== undefined && { subCategory: payload.subCategory }),
      ...(payload.rarity !== undefined && { rarity: payload.rarity }),
      ...(payload.isVegetarian !== undefined && { isVegetarian: payload.isVegetarian }),
      ...(payload.rating !== undefined && { rating: payload.rating }),
      ...(payload.imageUrl !== undefined && { imageUrl: payload.imageUrl }),
      ...(payload.description !== undefined && { description: payload.description }),
      ...(payload.restaurantName !== undefined && { restaurantName: payload.restaurantName }),
      ...(payload.restaurantAddress !== undefined && {
        restaurantAddress: payload.restaurantAddress,
      }),
      ...(payload.lat !== undefined && { lat: payload.lat }),
      ...(payload.lng !== undefined && { lng: payload.lng }),
    };

    const updated = await prisma.food.update({
      where: { id: foodId },
      data: updateData,
    });

    res.json({
      success: true,
      message: 'Cập nhật món ăn thành công.',
      data: formatFood(updated),
    });
  } catch (err) {
    next(err);
  }
};

router.put('/:id', verifyToken, requireAdmin, handleUpdateFood);
router.patch('/:id', verifyToken, requireAdmin, handleUpdateFood);

/**
 * DELETE /api/foods/:id (Admin only)
 */
router.delete(
  '/:id',
  verifyToken,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const foodId = req.params.id;
      const existing = await prisma.food.findUnique({ where: { id: foodId } });

      if (!existing) {
        res.status(404).json({
          success: false,
          message: 'Không tìm thấy món ăn cần xóa.',
        });
        return;
      }

      await prisma.food.delete({ where: { id: foodId } });

      res.json({
        success: true,
        message: `Đã xóa món ăn "${existing.name}" (${foodId}) thành công.`,
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
