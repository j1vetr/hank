import { runTrendyolMigration } from "../server/trendyol/migration";

// This repository is also deployed to the owner's independent PostgreSQL/Linux server.
// Use the same idempotent setup as the server, without starting another HTTP listener.
runTrendyolMigration().then(()=>process.exit(0)).catch(()=>{
  console.error("Trendyol veritabanı hazırlığı tamamlanamadı. Veritabanı erişimini kontrol edin.");
  process.exit(1);
});
