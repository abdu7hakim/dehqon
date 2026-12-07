import { useEffect, useState } from 'react'
import { createCrop, createPlanting, getCrops, getPlantings, harvestPlanting } from '../services/crops'
import { addField, createFarm, deleteFarm, getFarms, getFields } from '../services/farms'

export default function Farms() {
  const [farms, setFarms] = useState([])
  const [crops, setCrops] = useState([])
  const [selectedFarmId, setSelectedFarmId] = useState(null)
  const [fields, setFields] = useState([])
  const [plantings, setPlantings] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [showFarmForm, setShowFarmForm] = useState(false)
  const [farmForm, setFarmForm] = useState({ name: '', region: '', areaHa: '', soilType: 'qumoq' })
  const [fieldForm, setFieldForm] = useState({ name: '', areaHa: '', irrigationType: 'tomchilatib' })
  const [plantForm, setPlantForm] = useState({
    cropId: '',
    fieldId: '',
    areaHa: '',
    plantedDate: new Date().toISOString().split('T')[0],
  })
  const [newCropName, setNewCropName] = useState('')
  const [newCropCat, setNewCropCat] = useState('Meva')
  const [harvestInputs, setHarvestInputs] = useState({})

  useEffect(() => {
    let active = true
    async function init() {
      setLoading(true)
      try {
        const [fList, cList] = await Promise.all([getFarms(), getCrops()])
        if (!active) return
        setFarms(fList)
        setCrops(cList)
        if (fList.length > 0) setSelectedFarmId(fList[0].id)
      } catch (err) {
        if (active) setError(err.message || "Ma'lumotlarni yuklab bo'lmadi")
      } finally {
        if (active) setLoading(false)
      }
    }
    init()
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!selectedFarmId) return
    let active = true
    Promise.all([getFields(selectedFarmId), getPlantings(selectedFarmId)])
      .then(([fl, pl]) => {
        if (!active) return
        setFields(fl)
        setPlantings(pl)
      })
      .catch((err) => {
        if (active) setError(err.message)
      })
    return () => { active = false }
  }, [selectedFarmId])

  const handleCreateFarm = async (e) => {
    e.preventDefault()
    setError('')
    try {
      const created = await createFarm(farmForm)
      setFarms((prev) => [created, ...prev])
      setSelectedFarmId(created.id)
      setFarmForm({ name: '', region: '', areaHa: '', soilType: 'qumoq' })
      setShowFarmForm(false)
    } catch (err) {
      setError(err.message)
    }
  }

  const handleDeleteFarm = async (farmId) => {
    try {
      await deleteFarm(farmId)
      const next = farms.filter((f) => f.id !== farmId)
      setFarms(next)
      if (next.length === 0) {
        setSelectedFarmId(null)
        setFields([])
        setPlantings([])
      } else {
        setSelectedFarmId(next[0].id)
      }
    } catch (err) {
      setError(err.message)
    }
  }

  const handleAddField = async (e) => {
    e.preventDefault()
    if (!selectedFarmId) return
    setError('')
    try {
      const created = await addField(selectedFarmId, fieldForm)
      setFields((prev) => [created, ...prev])
      setFieldForm({ name: '', areaHa: '', irrigationType: 'tomchilatib' })
    } catch (err) {
      setError(err.message)
    }
  }

  const handleAddCrop = async (e) => {
    e.preventDefault()
    if (!newCropName.trim()) return
    setError('')
    try {
      const created = await createCrop({ name: newCropName.trim(), category: newCropCat })
      setCrops((prev) => [...prev, created])
      setPlantForm((prev) => ({ ...prev, cropId: created.id }))
      setNewCropName('')
    } catch (err) {
      setError(err.message)
    }
  }

  const handleCreatePlanting = async (e) => {
    e.preventDefault()
    if (!selectedFarmId) return
    setError('')
    try {
      await createPlanting(selectedFarmId, plantForm)
      const refreshed = await getPlantings(selectedFarmId)
      setPlantings(refreshed)
      setPlantForm((prev) => ({ ...prev, areaHa: '', fieldId: '' }))
    } catch (err) {
      setError(err.message)
    }
  }

  const handleHarvest = async (plantingId) => {
    const qty = Number(harvestInputs[plantingId])
    if (!qty || qty < 0) {
      setError("Hosil miqdorini (kg) to'g'ri kiriting")
      return
    }
    try {
      await harvestPlanting(plantingId, qty)
      const refreshed = await getPlantings(selectedFarmId)
      setPlantings(refreshed)
    } catch (err) {
      setError(err.message)
    }
  }

  const selectedFarm = farms.find((f) => f.id === selectedFarmId) || null

  return (
    <div className="max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Fermalar va Ekinlar</h1>
          <p className="text-sm text-gray-500 mt-1">Yer uchastkalari, dalalar va hosil hisoboti</p>
        </div>
        <button
          onClick={() => setShowFarmForm(!showFarmForm)}
          className="px-4 py-2 bg-gray-900 hover:bg-gray-800 text-white text-sm font-medium rounded-xl"
        >
          {showFarmForm ? 'Bekor qilish' : '+ Yangi ferma'}
        </button>
      </div>

      {error && (
        <div className="mb-4 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {showFarmForm && (
        <form onSubmit={handleCreateFarm} className="bg-white border border-gray-100 rounded-2xl p-5 mb-6 grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input
            type="text"
            value={farmForm.name}
            onChange={(e) => setFarmForm((p) => ({ ...p, name: e.target.value }))}
            placeholder="Ferma nomi"
            className="px-3 py-2 border border-gray-200 rounded-xl text-sm outline-none"
            required
          />
          <input
            type="text"
            value={farmForm.region}
            onChange={(e) => setFarmForm((p) => ({ ...p, region: e.target.value }))}
            placeholder="Viloyat / Tuman"
            className="px-3 py-2 border border-gray-200 rounded-xl text-sm outline-none"
          />
          <input
            type="number"
            step="0.1"
            value={farmForm.areaHa}
            onChange={(e) => setFarmForm((p) => ({ ...p, areaHa: e.target.value }))}
            placeholder="Maydon (ga)"
            className="px-3 py-2 border border-gray-200 rounded-xl text-sm outline-none"
            required
          />
          <div className="flex gap-2">
            <select
              value={farmForm.soilType}
              onChange={(e) => setFarmForm((p) => ({ ...p, soilType: e.target.value }))}
              className="flex-1 px-3 py-2 border border-gray-200 rounded-xl text-sm outline-none"
            >
              <option value="qumoq">Qumoq</option>
              <option value="qora tuproq">Qora tuproq</option>
              <option value="sho'r">Sho'r</option>
              <option value="toshloq">Toshloq</option>
            </select>
            <button type="submit" className="px-4 py-2 bg-emerald-600 text-white text-sm font-medium rounded-xl">
              Saqlash
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="h-48 bg-white rounded-2xl border border-gray-100 animate-pulse" />
      ) : farms.length === 0 ? (
        <div className="bg-white border border-gray-100 rounded-2xl p-12 text-center">
          <p className="text-base font-medium text-gray-900">Hali fermalar yo'q</p>
          <p className="text-sm text-gray-400 mt-1">Boshlash uchun "+ Yangi ferma" tugmasini bosing</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Farm selector */}
          <div className="space-y-3">
            {farms.map((f) => (
              <div
                key={f.id}
                onClick={() => setSelectedFarmId(f.id)}
                className={`p-4 rounded-2xl border cursor-pointer transition-all ${
                  selectedFarmId === f.id
                    ? 'bg-emerald-50/70 border-emerald-400'
                    : 'bg-white border-gray-100 hover:border-gray-200'
                }`}
              >
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-gray-900">{f.name}</h3>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {f.region || 'Hudud kiritilmagan'} • {f.areaHa} ga
                    </p>
                    {f.soilType && (
                      <span className="inline-block mt-1.5 text-[11px] bg-white px-2 py-0.5 rounded-full text-gray-600 border border-gray-200">
                        {f.soilType}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); handleDeleteFarm(f.id) }}
                    className="text-xs text-red-500 hover:text-red-700"
                  >
                    O'chirish
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Farm details: Fields + Plantings */}
          {selectedFarm && (
            <div className="lg:col-span-2 space-y-6">
              {/* Fields */}
              <div className="bg-white border border-gray-100 rounded-2xl p-5">
                <h3 className="text-base font-semibold text-gray-900 mb-3">
                  {selectedFarm.name} — Dalalar ({fields.length})
                </h3>
                <form onSubmit={handleAddField} className="grid grid-cols-1 sm:grid-cols-4 gap-2 mb-4">
                  <input
                    type="text"
                    value={fieldForm.name}
                    onChange={(e) => setFieldForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="Dala nomi"
                    className="px-3 py-2 border border-gray-200 rounded-xl text-xs outline-none"
                    required
                  />
                  <input
                    type="number"
                    step="0.1"
                    value={fieldForm.areaHa}
                    onChange={(e) => setFieldForm((p) => ({ ...p, areaHa: e.target.value }))}
                    placeholder="Maydon (ga)"
                    className="px-3 py-2 border border-gray-200 rounded-xl text-xs outline-none"
                    required
                  />
                  <select
                    value={fieldForm.irrigationType}
                    onChange={(e) => setFieldForm((p) => ({ ...p, irrigationType: e.target.value }))}
                    className="px-3 py-2 border border-gray-200 rounded-xl text-xs outline-none"
                  >
                    <option value="tomchilatib">Tomchilatib</option>
                    <option value="ariq">Ariq orqali</option>
                    <option value="yomg'irlatib">Yomg'irlatib</option>
                  </select>
                  <button type="submit" className="px-3 py-2 bg-gray-900 text-white text-xs font-medium rounded-xl">
                    Dala qo'shish
                  </button>
                </form>
                <div className="flex flex-wrap gap-2">
                  {fields.map((fl) => (
                    <div key={fl.id} className="px-3 py-2 bg-gray-50 rounded-xl text-xs">
                      <span className="font-medium text-gray-900">{fl.name}</span>
                      <span className="text-gray-500"> • {fl.areaHa} ga ({fl.irrigationType || 'oddiy'})</span>
                    </div>
                  ))}
                  {fields.length === 0 && <p className="text-xs text-gray-400">Hali dala qo'shilmagan</p>}
                </div>
              </div>

              {/* Plantings */}
              <div className="bg-white border border-gray-100 rounded-2xl p-5">
                <h3 className="text-base font-semibold text-gray-900 mb-3">Ekish va Hosil</h3>

                <form onSubmit={handleAddCrop} className="flex gap-2 mb-4 pb-4 border-b border-gray-100">
                  <input
                    type="text"
                    value={newCropName}
                    onChange={(e) => setNewCropName(e.target.value)}
                    placeholder="Yangi ekin turi (masalan: Pomidor)"
                    className="flex-1 px-3 py-2 border border-gray-200 rounded-xl text-xs outline-none"
                  />
                  <select
                    value={newCropCat}
                    onChange={(e) => setNewCropCat(e.target.value)}
                    className="px-3 py-2 border border-gray-200 rounded-xl text-xs outline-none"
                  >
                    <option value="Meva">Meva</option>
                    <option value="Sabzavot">Sabzavot</option>
                    <option value="Don mahsulotlari">Don mahsulotlari</option>
                  </select>
                  <button type="submit" className="px-3 py-2 border border-gray-200 text-xs font-medium rounded-xl hover:bg-gray-50">
                    + Ekin turi
                  </button>
                </form>

                <form onSubmit={handleCreatePlanting} className="grid grid-cols-1 sm:grid-cols-5 gap-2 mb-4">
                  <select
                    value={plantForm.cropId}
                    onChange={(e) => setPlantForm((p) => ({ ...p, cropId: e.target.value }))}
                    className="px-3 py-2 border border-gray-200 rounded-xl text-xs outline-none"
                    required
                  >
                    <option value="">Ekin tanlang</option>
                    {crops.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <select
                    value={plantForm.fieldId}
                    onChange={(e) => setPlantForm((p) => ({ ...p, fieldId: e.target.value }))}
                    className="px-3 py-2 border border-gray-200 rounded-xl text-xs outline-none"
                  >
                    <option value="">Dala (ixtiyoriy)</option>
                    {fields.map((fl) => <option key={fl.id} value={fl.id}>{fl.name}</option>)}
                  </select>
                  <input
                    type="number"
                    step="0.1"
                    value={plantForm.areaHa}
                    onChange={(e) => setPlantForm((p) => ({ ...p, areaHa: e.target.value }))}
                    placeholder="Maydon (ga)"
                    className="px-3 py-2 border border-gray-200 rounded-xl text-xs outline-none"
                    required
                  />
                  <input
                    type="date"
                    value={plantForm.plantedDate}
                    onChange={(e) => setPlantForm((p) => ({ ...p, plantedDate: e.target.value }))}
                    className="px-3 py-2 border border-gray-200 rounded-xl text-xs outline-none"
                    required
                  />
                  <button type="submit" className="px-3 py-2 bg-emerald-600 text-white text-xs font-medium rounded-xl">
                    Ekishni qayd etish
                  </button>
                </form>

                <div className="space-y-2.5">
                  {plantings.length === 0 ? (
                    <p className="text-xs text-gray-400">Hali ekish qayd etilmagan</p>
                  ) : (
                    plantings.map((pl) => (
                      <div key={pl.id} className="p-3 border border-gray-100 rounded-xl flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-medium text-gray-900">
                            {pl.cropName} <span className="text-xs text-gray-400">({pl.areaHa} ga)</span>
                          </p>
                          <p className="text-xs text-gray-400">Ekilgan: {pl.plantedDate}</p>
                        </div>
                        {pl.status === 'harvested' ? (
                          <span className="text-xs font-medium text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
                            Yig'ilgan: {pl.yieldKg?.toLocaleString()} kg ({pl.actualHarvestDate})
                          </span>
                        ) : (
                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              placeholder="Hosil (kg)"
                              value={harvestInputs[pl.id] || ''}
                              onChange={(e) =>
                                setHarvestInputs((prev) => ({ ...prev, [pl.id]: e.target.value }))
                              }
                              className="w-28 px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => handleHarvest(pl.id)}
                              className="px-3 py-1.5 bg-gray-900 text-white text-xs font-medium rounded-lg"
                            >
                              Yig'ish
                            </button>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
