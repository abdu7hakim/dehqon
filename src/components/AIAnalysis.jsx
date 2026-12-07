import { useState } from 'react'
import {
  detectDisease,
  getMarketAnalysis,
  getWeatherAdvisory,
  predictYield,
} from '../services/ai'

const mainTabs = [
  { id: 'yield', label: 'Hosil bashorati' },
  { id: 'disease', label: 'Kasallik aniqlash' },
  { id: 'weather', label: 'Ob-havo maslahati' },
  { id: 'market', label: 'Bozor tahlili' },
]

const COUNTRIES_META = {
  uz: { name: "O'zbekiston", flag: '🇺🇿' },
  kz: { name: "Qozog'iston", flag: '🇰🇿' },
  ru: { name: 'Rossiya', flag: '🇷🇺' },
  kg: { name: "Qirg'iziston", flag: '🇰🇬' },
  tj: { name: 'Tojikiston', flag: '🇹🇯' },
  tm: { name: 'Turkmaniston', flag: '🇹🇲' },
}

const CATEGORIES_META = [
  { id: 'fruits', label: 'Mevalar', icon: '🍎' },
  { id: 'vegetables', label: 'Sabzavotlar', icon: '🥬' },
  { id: 'grains', label: 'Don mahsulotlari', icon: '🌾' },
]

export default function AIAnalysis() {
  const [tab, setTab] = useState('yield')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)

  const [yieldForm, setYieldForm] = useState({ fieldArea: '', cropName: '', soilType: 'qumoq' })
  const [diseaseFile, setDiseaseFile] = useState(null)
  const [diseasePreview, setDiseasePreview] = useState(null)
  const [diseaseCrop, setDiseaseCrop] = useState('Olma')
  const [weatherLoc, setWeatherLoc] = useState({ lat: 41.2995, lng: 69.2401 })
  const [marketCat, setMarketCat] = useState('all')
  const [marketData, setMarketData] = useState(null)

  const handleTabChange = async (nextTab) => {
    setTab(nextTab)
    setResult(null)
    setError('')
    if (nextTab === 'market' && !marketData) {
      setLoading(true)
      try {
        const data = await getMarketAnalysis()
        setMarketData(data)
      } catch (err) {
        setError(err.message || "Bozor tahlilini yuklab bo'lmadi")
      } finally {
        setLoading(false)
      }
    }
  }

  const runYield = async (e) => {
    e.preventDefault()
    if (!yieldForm.fieldArea || !yieldForm.cropName) return
    setLoading(true)
    setError('')
    setResult(null)
    try {
      const data = await predictYield(yieldForm.fieldArea, yieldForm.cropName, yieldForm.soilType)
      setResult({ type: 'yield', data })
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const runDisease = async () => {
    if (!diseaseFile) return
    setLoading(true)
    setError('')
    setResult(null)
    try {
      const data = await detectDisease(diseaseFile, diseaseCrop)
      setResult({ type: 'disease', data })
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const runWeather = async () => {
    setLoading(true)
    setError('')
    setResult(null)
    try {
      const data = await getWeatherAdvisory(weatherLoc.lat, weatherLoc.lng)
      setResult({ type: 'weather', data })
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const filteredProducts = marketData
    ? marketCat === 'all'
      ? marketData.products
      : marketData.products.filter((p) => p.category === marketCat)
    : []

  const maxPriceAll = marketData
    ? Math.max(...marketData.products.flatMap((p) => Object.values(p.prices)), 1)
    : 1

  return (
    <div className="max-w-5xl mx-auto">
      <div className="mb-8">
        <h1 className="text-2xl font-semibold text-gray-900">AI Tahlillari</h1>
        <p className="text-sm text-gray-500 mt-1">Sun'iy intellekt va jonli ob-havo yordamida qishloq xo'jaligi tahlillari</p>
      </div>

      <div className="flex gap-1 bg-gray-100 rounded-xl p-1 mb-6 overflow-x-auto">
        {mainTabs.map((t) => (
          <button
            key={t.id}
            onClick={() => handleTabChange(t.id)}
            className={`px-4 py-2 text-sm font-medium rounded-lg transition-all whitespace-nowrap ${
              tab === t.id ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="mb-4 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="bg-white border border-gray-100 rounded-2xl p-6">
        {tab === 'yield' && (
          <form onSubmit={runYield}>
            <h3 className="text-base font-semibold text-gray-900 mb-4">Hosil bashorati</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1.5">Maydon (gektar)</label>
                <input
                  type="number"
                  step="0.1"
                  value={yieldForm.fieldArea}
                  onChange={(e) => setYieldForm((p) => ({ ...p, fieldArea: e.target.value }))}
                  placeholder="5.5"
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm outline-none focus:border-gray-400"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1.5">Ekin nomi</label>
                <input
                  type="text"
                  value={yieldForm.cropName}
                  onChange={(e) => setYieldForm((p) => ({ ...p, cropName: e.target.value }))}
                  placeholder="Bug'doy, Olma, Pomidor..."
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm outline-none focus:border-gray-400"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1.5">Tuproq turi</label>
                <select
                  value={yieldForm.soilType}
                  onChange={(e) => setYieldForm((p) => ({ ...p, soilType: e.target.value }))}
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm outline-none focus:border-gray-400"
                >
                  <option value="qumoq">Qumoq</option>
                  <option value="qora tuproq">Qora tuproq</option>
                  <option value="sho'r">Sho'r</option>
                  <option value="toshloq">Toshloq</option>
                </select>
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2.5 bg-gray-900 hover:bg-gray-800 disabled:bg-gray-300 text-white text-sm font-medium rounded-xl transition-all"
            >
              {loading ? 'Hisoblanmoqda...' : 'Bashorat qilish'}
            </button>
          </form>
        )}

        {tab === 'disease' && (
          <div>
            <h3 className="text-base font-semibold text-gray-900 mb-4">Kasallik aniqlash</h3>
            <div className="mb-4 max-w-xs">
              <label className="block text-xs font-medium text-gray-600 mb-1.5">Ekin turi</label>
              <input
                type="text"
                value={diseaseCrop}
                onChange={(e) => setDiseaseCrop(e.target.value)}
                placeholder="Olma, Pomidor..."
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm outline-none"
              />
            </div>
            <div className="flex items-center gap-4 mb-4">
              <div className={`w-28 h-28 rounded-xl border-2 border-dashed flex items-center justify-center overflow-hidden ${diseasePreview ? 'border-emerald-200' : 'border-gray-200'}`}>
                {diseasePreview ? (
                  <img src={diseasePreview} alt="preview" className="w-full h-full object-cover" />
                ) : (
                  <svg className="w-10 h-10 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.41a2.25 2.25 0 013.182 0l2.909 2.91" />
                  </svg>
                )}
              </div>
              <div>
                <input
                  type="file"
                  accept="image/*"
                  id="diseaseImg"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files[0]
                    if (!f) return
                    setDiseaseFile(f)
                    const r = new FileReader()
                    r.onload = () => setDiseasePreview(r.result)
                    r.readAsDataURL(f)
                  }}
                />
                <label htmlFor="diseaseImg" className="px-4 py-2 border border-gray-200 rounded-xl text-xs font-medium text-gray-600 hover:bg-gray-50 cursor-pointer">
                  Rasm yuklash
                </label>
                {diseasePreview && (
                  <button
                    onClick={() => { setDiseaseFile(null); setDiseasePreview(null) }}
                    className="block mt-2 text-xs text-red-500"
                  >
                    O'chirish
                  </button>
                )}
              </div>
            </div>
            <button
              onClick={runDisease}
              disabled={loading || !diseaseFile}
              className="px-5 py-2.5 bg-gray-900 hover:bg-gray-800 disabled:bg-gray-300 text-white text-sm font-medium rounded-xl transition-all"
            >
              {loading ? 'Tahlil qilinmoqda...' : 'Tahlil qilish'}
            </button>
          </div>
        )}

        {tab === 'weather' && (
          <div>
            <h3 className="text-base font-semibold text-gray-900 mb-4">Ob-havo maslahati (Open-Meteo)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1.5">Kenglik (latitude)</label>
                <input
                  type="number"
                  step="0.0001"
                  value={weatherLoc.lat}
                  onChange={(e) => setWeatherLoc((p) => ({ ...p, lat: parseFloat(e.target.value) || 0 }))}
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm outline-none focus:border-gray-400"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1.5">Uzunlik (longitude)</label>
                <input
                  type="number"
                  step="0.0001"
                  value={weatherLoc.lng}
                  onChange={(e) => setWeatherLoc((p) => ({ ...p, lng: parseFloat(e.target.value) || 0 }))}
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm outline-none focus:border-gray-400"
                />
              </div>
            </div>
            <button
              onClick={runWeather}
              disabled={loading}
              className="px-5 py-2.5 bg-gray-900 hover:bg-gray-800 disabled:bg-gray-300 text-white text-sm font-medium rounded-xl transition-all"
            >
              {loading ? 'Yuklanmoqda...' : "Ma'lumot olish"}
            </button>
          </div>
        )}

        {tab === 'market' && marketData && (
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-semibold text-gray-900">Bozorlar tahlili</h3>
                <p className="text-xs text-gray-500">Markaziy Osiyo va Rossiya bozorlari bilan taqqoslash</p>
              </div>
            </div>

            <div className="flex gap-1.5 mb-5 overflow-x-auto">
              <button
                onClick={() => setMarketCat('all')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap ${marketCat === 'all' ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-600'}`}
              >
                Hammasi
              </button>
              {CATEGORIES_META.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setMarketCat(c.id)}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap ${marketCat === c.id ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-600'}`}
                >
                  {c.icon} {c.label}
                </button>
              ))}
            </div>

            <div className="space-y-4">
              {filteredProducts.map((p) => {
                const exportMeta = COUNTRIES_META[p.bestExportMarket]
                return (
                  <div key={p.name} className="border border-gray-100 rounded-2xl p-4">
                    <div className="flex flex-wrap items-center gap-2 mb-3">
                      <span className="text-sm font-semibold text-gray-900">{p.name}</span>
                      {p.localListingsCount > 0 && (
                        <span className="text-[11px] bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full">
                          Bozorda {p.localListingsCount} ta taklif
                        </span>
                      )}
                      <span className="ml-auto text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full">
                        Eng foydali eksport: {exportMeta?.flag} {exportMeta?.name} ({p.bestExportPrice.toLocaleString()} so'm)
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      {marketData.countries.map((c) => {
                        const price = p.prices[c.id]
                        const meta = COUNTRIES_META[c.id]
                        const barWidth = (price / maxPriceAll) * 100
                        const isBestExport = c.id === p.bestExportMarket
                        return (
                          <div key={c.id} className="flex items-center gap-3">
                            <span className="w-6 text-center text-sm">{meta?.flag}</span>
                            <span className="w-28 text-[11px] text-gray-500 truncate">{c.name}</span>
                            <div className="flex-1 h-6 bg-gray-50 rounded-lg overflow-hidden relative">
                              <div
                                className={`h-full rounded-lg ${isBestExport ? 'bg-emerald-500' : 'bg-gray-200'}`}
                                style={{ width: `${barWidth}%` }}
                              />
                              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-gray-800">
                                {price.toLocaleString()} so'm
                              </span>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>

            {marketData.recommendations?.length > 0 && (
              <div className="mt-6 pt-5 border-t border-gray-100 space-y-2">
                {marketData.recommendations.map((rec, i) => (
                  <div key={i} className="bg-amber-50 rounded-xl p-3 text-sm text-amber-900">
                    💡 {rec}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {result && (tab === 'yield' || tab === 'disease' || tab === 'weather') && (
          <div className="mt-6 pt-6 border-t border-gray-100">
            {result.type === 'yield' && (
              <div className="space-y-4">
                <div className="flex items-end gap-4">
                  <div>
                    <p className="text-xs text-gray-500 mb-1">Bashorat qilingan hosil</p>
                    <p className="text-3xl font-bold text-gray-900">{result.data.predictedYieldKg.toLocaleString()} kg</p>
                  </div>
                  <span className="text-xs font-medium text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-full">
                    Ishonchlilik: {(result.data.confidence * 100).toFixed(0)}% ({result.data.source})
                  </span>
                </div>
                <ul className="space-y-1.5">
                  {(result.data.recommendations || []).map((r, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm text-gray-600">
                      <span className="text-emerald-500">✓</span> {r}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {result.type === 'disease' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-gray-500">Aniqlangan holat</p>
                    <p className="text-lg font-semibold text-gray-900">{result.data.disease}</p>
                  </div>
                  <span className="text-xs bg-red-50 text-red-700 font-medium px-2.5 py-1 rounded-full">
                    Ehtimollik: {(result.data.probability * 100).toFixed(0)}%
                  </span>
                </div>
                <div className="bg-gray-50 rounded-xl p-4">
                  <p className="text-xs text-gray-500 mb-1">Davolash tavsiyasi</p>
                  <p className="text-sm text-gray-900">{result.data.treatment}</p>
                  {result.data.note && <p className="text-xs text-amber-600 mt-2">{result.data.note}</p>}
                </div>
              </div>
            )}

            {result.type === 'weather' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { label: 'Harorat', value: `${result.data.temperature}°C` },
                    { label: 'Namlik', value: `${result.data.humidity}%` },
                    { label: "Yog'in", value: `${result.data.rainfallMm} mm` },
                    { label: 'Shamol', value: `${result.data.windSpeedKmh} km/soat` },
                  ].map((s) => (
                    <div key={s.label} className="bg-gray-50 rounded-xl p-4 text-center">
                      <p className="text-xs text-gray-500 mb-1">{s.label}</p>
                      <p className="text-xl font-bold text-gray-900">{s.value}</p>
                    </div>
                  ))}
                </div>
                {result.data.warning && (
                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs font-medium text-amber-800">
                    ⚠️ {result.data.warning}
                  </div>
                )}
                <div className="bg-emerald-50 rounded-xl p-4">
                  <p className="text-xs font-medium text-emerald-700 mb-0.5">
                    Maslahat ({result.data.source})
                  </p>
                  <p className="text-sm text-emerald-800">{result.data.advisory}</p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
