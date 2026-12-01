import app from './app';
import { prisma } from './lib/prisma';
import { ensureDatabaseSeeded } from './lib/autoSeed';

const PORT = Number(process.env.PORT) || 10000;

async function bootstrap() {
  try {
    await prisma.$connect();
    console.log('✅ Đã kết nối cơ sở dữ liệu qua Prisma ORM.');

    await ensureDatabaseSeeded();

    const server = app.listen(PORT, '0.0.0.0', () => {
      console.log(`🚀 Server "Hôm Nay Ăn Gì?" đang chạy tại: http://0.0.0.0:${PORT}`);
      console.log(`📚 Health check: http://0.0.0.0:${PORT}/api/health`);
    });

    const shutdown = async (signal: string) => {
      console.log(`\n🛑 Nhận tín hiệu ${signal}, đang đóng kết nối an toàn...`);
      server.close(async () => {
        await prisma.$disconnect();
        process.exit(0);
      });
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (error) {
    console.error('❌ Không thể khởi động server:', error);
    await prisma.$disconnect();
    process.exit(1);
  }
}

bootstrap();
