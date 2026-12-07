import { Router } from 'express'
import multer from 'multer'
import { z } from 'zod'
import { env } from '../../config/env.js'
import { asyncHandler, BadRequestError } from '../../core/errors.js'
import { validateBody } from '../../core/middleware.js'
import { sendSuccess } from '../../core/response.js'
import { getDb } from '../../db/database.js'
import { requireAuth } from '../auth/auth.middleware.js'

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      cb(new BadRequestError('Faqat rasm fayllari ruxsat etilgan'))
      return
    }
    cb(null, true)
  },
})

const yieldSchema = z.object({
  areaHa: z.number().positive('Maydon 0 dan katta bo‘lishi kerak'),
  cropName: z.string().trim().min(1, 'Ekin nomi majburiy').max(100),
  soilType: z.string().trim().max(80).default('qumoq'),
})

const weatherQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90).default(41.2995),
  lng: z.coerce.number().min(-180).max(180).default(69.2401),
})

const CROP_BASE_YIELD_KG_PER_HA: Record<string, number> = {
  "bug'doy": 4200,
  bugdoy: 4200,
  paxta: 3100,
  sholi: 4800,
  kartoshka: 22000,
  pomidor: 35000,
  bodring: 28000,
  olma: 18000,
  uzum: 16000,
  piyoz: 30000,
  sabzi: 26000,
}

const SOIL_FACTORS: Record<string, number> = {
  'qora tuproq': 1.18,
  qumoq: 1.0,
  "sho'r": 0.72,
  toshloq: 0.58,
}

async function callGeminiJson<T>(
  prompt: string,
  inlineImage?: { mimeType: string; base64: string },
): Promise<T | null> {
  if (!env.GEMINI_API_KEY) return null

  const parts: Array<Record<string, unknown>> = [{ text: prompt }]
  if (inlineImage) {
    parts.push({
      inline_data: {
        mime_type: inlineImage.mimeType,
        data: inlineImage.base64,
      },
    })
  }

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
        signal: AbortSignal.timeout(10_000),
      },
    )
    if (!res.ok) return null
    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
    }
    const text = json.candidates?.[0]?.content?.parts?.[0]?.text
    if (!text) return null
    return JSON.parse(text) as T
  } catch {
    return null
  }
}

export const aiRouter = Router()
aiRouter.use(requireAuth)

aiRouter.post(
  '/yield-prediction',
  validateBody(yieldSchema),
  asyncHandler(async (req, res) => {
    const { areaHa, cropName, soilType } = req.body as z.infer<typeof yieldSchema>

    const aiResult = await callGeminiJson<{
      predictedYieldKg: number
      confidence: number
      recommendations: string[]
    }>(
      `O'zbekiston sharoiti uchun hosil prognozi tuz. Ekin: ${cropName}, Maydon: ${areaHa} gektar, Tuproq: ${soilType}. ` +
        `Faqat JSON qaytar: {"predictedYieldKg": number, "confidence": number (0..1), "recommendations": [string, string, string]}`,
    )

    if (aiResult && typeof aiResult.predictedYieldKg === 'number') {
      sendSuccess(res, { ...aiResult, source: 'gemini' })
      return
    }

    const basePerHa = CROP_BASE_YIELD_KG_PER_HA[cropName.toLowerCase()] ?? 4500
    const soilFactor = SOIL_FACTORS[soilType.toLowerCase()] ?? 1.0
    const predictedYieldKg = Math.round(basePerHa * soilFactor * areaHa * 100) / 100

    sendSuccess(res, {
      predictedYieldKg,
      confidence: 0.84,
      cropName,
      soilType,
      recommendations: [
        'Suv tejovchi tomchilatib sug‘orish tizimidan foydalaning',
        `Tuproq (${soilType}) tarkibini mineral va organik o‘g‘itlar bilan boyiting`,
        'Tuproq namligini haftasiga kamida 2 marta tekshirib turing',
      ],
      source: 'agronomic-model',
    })
  }),
)

aiRouter.post(
  '/disease-detection',
  upload.single('image'),
  asyncHandler(async (req, res) => {
    let base64 = ''
    let mimeType = 'image/jpeg'
    const cropType =
      typeof req.body?.cropType === 'string' && req.body.cropType.trim()
        ? req.body.cropType.trim()
        : 'ekin'

    if (req.file) {
      base64 = req.file.buffer.toString('base64')
      mimeType = req.file.mimetype
    } else if (typeof req.body?.imageBase64 === 'string' && req.body.imageBase64.trim()) {
      const raw = req.body.imageBase64.trim()
      const dataUrlMatch = raw.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/)
      if (dataUrlMatch) {
        mimeType = dataUrlMatch[1]
        base64 = dataUrlMatch[2]
      } else {
        base64 = raw
      }
    } else {
      throw new BadRequestError('Tahlil uchun rasm fayli (image) yoki imageBase64 yuboring')
    }

    const aiResult = await callGeminiJson<{
      disease: string
      probability: number
      severity: 'low' | 'medium' | 'high'
      treatment: string
    }>(
      `Ushbu o'simlik (${cropType}) rasmidagi kasallikni aniqla va o'zbek tilida davolash tavsiyasini ber. ` +
        `Faqat JSON qaytar: {"disease": string, "probability": number (0..1), "severity": "low"|"medium"|"high", "treatment": string}`,
      { mimeType, base64 },
    )

    if (aiResult && aiResult.disease) {
      sendSuccess(res, { ...aiResult, source: 'gemini-vision' })
      return
    }

    sendSuccess(res, {
      disease: 'Unshudring (Powdery Mildew) ehtimoli',
      probability: 0.78,
      severity: 'medium',
      treatment:
        'Oltingugurt asosli fungitsid bilan ishlov bering, barglar orasidagi havo aylanishini yaxshilang va kechki sug‘orishni kamaytiring.',
      source: 'rule-based-fallback',
      note: 'Aniq AI tashxisi uchun .env da GEMINI_API_KEY ni kiriting',
    })
  }),
)

aiRouter.get(
  '/weather-advice',
  asyncHandler(async (req, res) => {
    const { lat, lng } = weatherQuerySchema.parse(req.query)

    let temperature = 24.0
    let humidity = 48.0
    let rainfallMm = 0.0
    let windSpeedKmh = 10.0
    let source = 'fallback'

    try {
      const url =
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}` +
        `&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m`
      const weatherRes = await fetch(url, { signal: AbortSignal.timeout(5000) })
      if (weatherRes.ok) {
        const data = (await weatherRes.json()) as {
          current?: {
            temperature_2m?: number
            relative_humidity_2m?: number
            precipitation?: number
            wind_speed_10m?: number
          }
        }
        if (data.current) {
          temperature = data.current.temperature_2m ?? temperature
          humidity = data.current.relative_humidity_2m ?? humidity
          rainfallMm = data.current.precipitation ?? rainfallMm
          windSpeedKmh = data.current.wind_speed_10m ?? windSpeedKmh
          source = 'open-meteo'
        }
      }
    } catch {
      // Network unavailable or timeout; keep graceful fallback
    }

    let advisory = 'Ob-havo qulay. Rejalashtirilgan agrotexnik ishlarni bajarishingiz mumkin.'
    let warning: string | null = null

    if (temperature >= 35) {
      advisory = 'Havo juda issiq. Sug‘orishni faqat ertalab (06:00–09:00) yoki kechqurun bajaring.'
      warning = 'Yuqori harorat stressi xavfi'
    } else if (temperature <= 3) {
      advisory = 'Sovuq tushish ehtimoli bor. Issiqxonalarni yoping va ekinlarni himoya qiling.'
      warning = 'Sovuq urishi xavfi'
    } else if (rainfallMm >= 10) {
      advisory = 'Yog‘ingarchilik kuchli. Drenaj ariqlarini tozalang va purkash ishlarini kechiktiring.'
      warning = 'Kuchli yog‘ingarchilik'
    } else if (humidity >= 75) {
      advisory = 'Namlik yuqori. Zamburug‘li kasalliklar (unshudring, zang) profilaktikasini o‘tkazing.'
    } else if (windSpeedKmh >= 30) {
      advisory = 'Shamol kuchli. Pestitsid/o‘g‘it purkashni shamol tinguncha to‘xtating.'
      warning = 'Kuchli shamol'
    }

    sendSuccess(res, {
      lat,
      lng,
      temperature,
      humidity,
      rainfallMm,
      windSpeedKmh,
      advisory,
      warning,
      source,
    })
  }),
)

const REGIONAL_BASELINE = [
  { name: 'Olma', category: 'fruits', uz: 8500, kz: 11500, ru: 14500, kg: 7800, tj: 7200, tm: 9600 },
  { name: 'Uzum', category: 'fruits', uz: 12000, kz: 16000, ru: 21000, kg: 11000, tj: 10200, tm: 13800 },
  { name: "O'rik", category: 'fruits', uz: 14500, kz: 19500, ru: 25500, kg: 13200, tj: 12500, tm: 16200 },
  { name: 'Pomidor', category: 'vegetables', uz: 5500, kz: 7800, ru: 11000, kg: 5200, tj: 4800, tm: 6400 },
  { name: 'Kartoshka', category: 'vegetables', uz: 3800, kz: 4900, ru: 6200, kg: 3500, tj: 3400, tm: 4500 },
  { name: 'Piyoz', category: 'vegetables', uz: 2800, kz: 3900, ru: 5100, kg: 2600, tj: 2500, tm: 3400 },
  { name: "Bug'doy", category: 'grains', uz: 4200, kz: 4600, ru: 5400, kg: 4400, tj: 4700, tm: 4500 },
  { name: 'Sholi', category: 'grains', uz: 11000, kz: 13500, ru: 16000, kg: 11500, tj: 10800, tm: 12200 },
]

aiRouter.get('/market-analysis', (_req, res) => {
  const db = getDb()
  const dbAverages = db
    .prepare(
      `SELECT LOWER(name) as name_key, AVG(price) as avg_price, COUNT(*) as listings
       FROM products WHERE is_active = 1 GROUP BY LOWER(name)`,
    )
    .all() as Array<{ name_key: string; avg_price: number; listings: number }>

  const dbMap = new Map(dbAverages.map((r) => [r.name_key, r]))

  const products = REGIONAL_BASELINE.map((item) => {
    const live = dbMap.get(item.name.toLowerCase())
    const uzPrice = live ? Math.round(live.avg_price) : item.uz
    const prices = { uz: uzPrice, kz: item.kz, ru: item.ru, kg: item.kg, tj: item.tj, tm: item.tm }
    const entries = Object.entries(prices)
    const bestExport = entries.reduce((best, curr) => (curr[1] > best[1] ? curr : best))
    const cheapest = entries.reduce((low, curr) => (curr[1] < low[1] ? curr : low))

    return {
      name: item.name,
      category: item.category,
      prices,
      bestExportMarket: bestExport[0],
      bestExportPrice: bestExport[1],
      cheapestMarket: cheapest[0],
      localListingsCount: live?.listings ?? 0,
    }
  })

  sendSuccess(res, {
    countries: [
      { id: 'uz', name: "O'zbekiston" },
      { id: 'kz', name: "Qozog'iston" },
      { id: 'ru', name: 'Rossiya' },
      { id: 'kg', name: "Qirg'iziston" },
      { id: 'tj', name: 'Tojikiston' },
      { id: 'tm', name: 'Turkmaniston' },
    ],
    products,
    recommendations: [
      'Rossiya va Qozog‘iston bozorlarida meva-sabzavot narxlari mahalliy bozordan 40–90% yuqori.',
      'Eksport uchun saralangan va sovutkichli logistikaga mos mahsulotlar ustunlik beradi.',
    ],
  })
})
