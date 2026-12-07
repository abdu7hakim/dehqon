import crypto from 'node:crypto'
import { hashPassword } from '../core/security.js'
import { closeDb, getDb, withTransaction } from './database.js'

function seed() {
  const db = getDb()
  const existingUsers = db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number }
  if (existingUsers.count > 0) {
    console.info('Database already seeded, skipping.')
    closeDb()
    return
  }

  const now = new Date().toISOString()

  withTransaction(db, () => {
    const adminId = crypto.randomUUID()
    const farmerId = crypto.randomUUID()
    const buyerId = crypto.randomUUID()
    const driverUserId = crypto.randomUUID()

    const insertUser = db.prepare(
      `INSERT INTO users (id, first_name, last_name, email, phone, password_hash, role, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
    )
    insertUser.run(adminId, 'Admin', 'DehqonAI', 'admin@dehqon.ai', '+998901000001', hashPassword('Admin123!'), 'admin', now, now)
    insertUser.run(farmerId, 'Azizbek', 'Karimov', 'fermer@dehqon.ai', '+998901000002', hashPassword('Farmer123!'), 'farmer', now, now)
    insertUser.run(buyerId, 'Dilshod', 'Tursunov', 'haridor@dehqon.ai', '+998901000003', hashPassword('Buyer123!'), 'buyer', now, now)
    insertUser.run(driverUserId, 'Akmal', 'Rahimov', 'driver@dehqon.ai', '+998901000004', hashPassword('Driver123!'), 'driver', now, now)

    const farmId = crypto.randomUUID()
    db.prepare(
      `INSERT INTO farms (id, user_id, name, region, area_ha, soil_type, lat, lng, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(farmId, farmerId, 'Oltin Vodiy Bog‘i', 'Farg‘ona', 12.5, 'qumoq', 40.3864, 71.7864, now, now)

    const fieldId = crypto.randomUUID()
    db.prepare(
      `INSERT INTO fields (id, farm_id, name, area_ha, soil_type, irrigation_type, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(fieldId, farmId, 'Shimoliy uchastka', 5.0, 'qumoq', 'tomchilatib', now)

    const appleCropId = crypto.randomUUID()
    const wheatCropId = crypto.randomUUID()
    db.prepare(
      `INSERT INTO crops (id, name, category, optimal_temp_min, optimal_temp_max, growth_days, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(appleCropId, 'Olma', 'Meva', 12, 28, 150, now)
    db.prepare(
      `INSERT INTO crops (id, name, category, optimal_temp_min, optimal_temp_max, growth_days, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(wheatCropId, "Bug'doy", 'Don mahsulotlari', 10, 26, 210, now)

    const insertProduct = db.prepare(
      `INSERT INTO products (id, seller_id, name, category, price, quantity, unit, description, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
    )
    insertProduct.run(crypto.randomUUID(), farmerId, 'Qizil olma (Simirenko)', 'Meva', 8500, 1200, 'kg', 'Farg‘ona bog‘laridan yangi terilgan olma', now, now)
    insertProduct.run(crypto.randomUUID(), farmerId, 'Sariq pomidor', 'Sabzavot', 6000, 800, 'kg', 'Issiqxona va ochiq dala pomidori', now, now)
    insertProduct.run(crypto.randomUUID(), farmerId, 'Oliy nav bug‘doy', 'Don mahsulotlari', 4200, 5000, 'kg', 'Tozalangan quruq bug‘doy', now, now)

    const insertDriver = db.prepare(
      `INSERT INTO drivers (id, user_id, name, phone, vehicle_type, vehicle_plate, max_weight_kg, is_available, current_lat, current_lng, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
    )
    insertDriver.run(crypto.randomUUID(), driverUserId, 'Akmal Rahimov', '+998901000004', 'MAN TGS', '01 A 123 BB', 12000, 41.3112, 69.2797, now)
    insertDriver.run(crypto.randomUUID(), null, 'Botir Alimov', '+998912345678', 'ZIL-130', '40 B 456 CC', 5000, 40.3864, 71.7864, now)
  })

  console.info('Seed data inserted successfully.')
  closeDb()
}

seed()
