import { runProductArchiveMigration } from "../server/productArchiveMigration";

runProductArchiveMigration().then(() => process.exit(0)).catch(() => {
  console.error("Ürün arşivi veritabanı hazırlığı tamamlanamadı. Veritabanı erişimini kontrol edin.");
  process.exit(1);
});
