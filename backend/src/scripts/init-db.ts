import { createConnection } from 'mongoose';
import { mongoUri, registerModels } from '../database/models';

async function main() {
  const connection = await createConnection(mongoUri(), { serverSelectionTimeoutMS: 5000, autoIndex: false }).asPromise();
  try {
    for (const model of Object.values(registerModels(connection))) {
      await model.createCollection();
      await model.createIndexes();
      console.log(`Sẵn sàng: ${model.collection.collectionName}`);
    }
  } finally { await connection.close(); }
}
main().catch(() => { console.error('Không khởi tạo được CSDL. Kiểm tra kết nối hoặc dữ liệu vi phạm unique index; không có index nào bị tự xóa.'); process.exitCode = 1; });
