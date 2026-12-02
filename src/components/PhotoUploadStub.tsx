"use client"

import { useRef, useState } from "react"
import { Camera, Receipt, PencilLine, Loader2, Sparkles, X, CheckCircle2, AlertTriangle } from "lucide-react"
import { usePantry } from "@/context/PantryContext"

type ScanType = "receipt" | "fridge" | "handwritten"

interface ScannedItem {
  name: string
  category: string
  quantity: number
  expiration_date: string
  location: string
  opened?: boolean
}

const toLocation = (loc: string): "fridge" | "pantry" | "freezer" =>
  loc === "pantry" || loc === "freezer" ? loc : "fridge"

export default function PhotoUploadStub({
  scanType = "receipt",
}: {
  scanType?: ScanType
}) {
  const { addItem, checkPantryDuplicate } = usePantry()
  const [scanProgress, setScanProgress] = useState<{ current: number; total: number } | null>(null)
  const [skippedItems, setSkippedItems] = useState<ScannedItem[]>([])
  const [showSkippedBanner, setShowSkippedBanner] = useState(false)
  const [addedCount, setAddedCount] = useState<number | null>(null)
  const [scanError, setScanError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // Phone photos (especially iPhone receipts) can be several MB, which is slow to upload
  // and can exceed the server's request-size limit once base64-encoded. Downscale to a
  // size that is still plenty sharp for reading a receipt.
  const MAX_DIMENSION = 2000

  const fileToBase64 = (file: File): Promise<{ base64: string; mimeType: string }> =>
    new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file)
      const img = new Image()
      img.onload = () => {
        URL.revokeObjectURL(url)
        const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height))
        const canvas = document.createElement("canvas")
        canvas.width = Math.round(img.width * scale)
        canvas.height = Math.round(img.height * scale)
        const ctx = canvas.getContext("2d")
        if (!ctx) return reject(new Error("canvas unavailable"))
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        const dataUrl = canvas.toDataURL("image/jpeg", 0.85)
        resolve({ base64: dataUrl.split(",")[1], mimeType: "image/jpeg" })
      }
      img.onerror = () => {
        URL.revokeObjectURL(url)
        // Browser can't decode it as an image; fall back to sending the raw file.
        const reader = new FileReader()
        reader.onload = () => {
          const [meta, base64] = (reader.result as string).split(",")
          resolve({ base64, mimeType: meta.match(/:(.*?);/)?.[1] ?? "image/jpeg" })
        }
        reader.onerror = () => reject(new Error("read failed"))
        reader.readAsDataURL(file)
      }
      img.src = url
    })

  const scanFile = async (file: File): Promise<ScannedItem[]> => {
    let payload: { base64: string; mimeType: string }
    try {
      payload = await fileToBase64(file)
    } catch {
      throw new Error("We couldn't read that photo. Try taking it again.")
    }

    let res: Response
    try {
      res = await fetch("/api/scan-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: payload.base64, mimeType: payload.mimeType, type: scanType }),
      })
    } catch {
      throw new Error("Couldn't reach MyPlantry. Check your connection and try again.")
    }

    const data = await res.json().catch(() => null)
    if (!res.ok) {
      if (data?.error === "limit_reached") throw new Error("Photo scanning is a Pro feature. Upgrade to scan receipts and photos.")
      if (res.status === 413) throw new Error("That photo is too large. Try a smaller photo.")
      throw new Error(typeof data?.error === "string" ? data.error : "Something went wrong scanning that photo. Please try again.")
    }
    const items: unknown = data?.items
    return Array.isArray(items)
      ? items.filter((i): i is ScannedItem => !!i && typeof i.name === "string" && i.name.trim() !== "")
      : []
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    if (!files.length) return

    setScanProgress({ current: 0, total: files.length })
    setShowSkippedBanner(false)
    setSkippedItems([])
    setAddedCount(null)
    setScanError(null)

    try {
      const allItems: ScannedItem[] = []
      let failures = 0
      let lastError = ""

      for (let i = 0; i < files.length; i++) {
        setScanProgress({ current: i + 1, total: files.length })
        try {
          allItems.push(...(await scanFile(files[i])))
        } catch (err) {
          failures++
          lastError = err instanceof Error ? err.message : String(err)
        }
      }

      if (failures === files.length) {
        setScanError(lastError)
        return
      }
      if (allItems.length === 0) {
        setScanError("We couldn't find any items in that photo. Try a clearer, well-lit shot.")
        return
      }
      if (failures > 0) {
        setScanError(`${failures} of ${files.length} photos couldn't be scanned: ${lastError}`)
      }

      // Deduplicate within batch and against existing pantry
      const newItems: ScannedItem[] = []
      const duplicates: ScannedItem[] = []
      const seenNames = new Set<string>()

      for (const item of allItems) {
        const key = item.name.toLowerCase()
        if (seenNames.has(key)) continue
        seenNames.add(key)
        if (checkPantryDuplicate(item.name)) {
          duplicates.push(item)
        } else {
          newItems.push(item)
        }
      }

      for (const item of newItems) {
        await addItem({
          name: item.name,
          category: item.category,
          quantity: item.quantity ?? 1,
          expiration_date: item.expiration_date,
          location: toLocation(item.location),
          opened: item.opened ?? false,
        })
      }

      setAddedCount(newItems.length)
      if (duplicates.length > 0) {
        setSkippedItems(duplicates)
        setShowSkippedBanner(true)
      }
    } catch (err) {
      console.error("scan failed:", err)
      setScanError("Something went wrong adding the scanned items. Please try again.")
    } finally {
      setScanProgress(null)
      if (inputRef.current) inputRef.current.value = ""
    }
  }

  const addSkippedItems = async () => {
    for (const item of skippedItems) {
      await addItem({
        name: item.name,
        category: item.category,
        quantity: item.quantity ?? 1,
        expiration_date: item.expiration_date,
        location: toLocation(item.location),
        opened: false,
      })
    }
    setShowSkippedBanner(false)
    setSkippedItems([])
  }

  const isScanning = scanProgress !== null

  const idleContent: Record<ScanType, { icons: React.ReactNode; heading: string; sub: string }> = {
    fridge: {
      icons: (
        <div className="w-10 h-10 rounded-full bg-white shadow-sm flex items-center justify-center border border-[#003527]/10 group-hover:-translate-y-1 transition-transform">
          <Camera className="w-5 h-5 text-[#2b6954]" />
        </div>
      ),
      heading: "Snap a photo of your fridge or shelf",
      sub: "AI will identify everything inside",
    },
    receipt: {
      icons: (
        <div className="flex -space-x-2">
          <div className="w-10 h-10 rounded-full bg-white shadow-sm flex items-center justify-center border border-[#003527]/10 z-10 group-hover:-translate-y-1 transition-transform">
            <Camera className="w-5 h-5 text-[#2b6954]" />
          </div>
          <div className="w-10 h-10 rounded-full bg-white shadow-sm flex items-center justify-center border border-[#003527]/10 group-hover:-translate-y-1 transition-transform delay-75">
            <Receipt className="w-5 h-5 text-[#2b6954]" />
          </div>
        </div>
      ),
      heading: "Scan your grocery receipt",
      sub: "Paper or on-screen — one or more photos",
    },
    handwritten: {
      icons: (
        <div className="w-10 h-10 rounded-full bg-white shadow-sm flex items-center justify-center border border-[#003527]/10 group-hover:-translate-y-1 transition-transform">
          <PencilLine className="w-5 h-5 text-[#2b6954]" />
        </div>
      ),
      heading: "Photo of your handwritten list",
      sub: "AI will transcribe the items for you",
    },
  }

  const { icons, heading, sub } = idleContent[scanType]

  return (
    <div className="flex flex-col gap-2">
      <label className="w-full relative overflow-hidden group border-2 border-dashed border-[#2b6954]/30 bg-[#2b6954]/5 hover:bg-[#2b6954]/10 hover:border-[#2b6954]/50 transition-all rounded-xl p-6 flex flex-col items-center justify-center gap-3 cursor-pointer">
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          className="sr-only"
          onChange={handleFileChange}
          disabled={isScanning}
        />
        {isScanning ? (
          <>
            <Loader2 className="w-8 h-8 text-[#2b6954] animate-spin" />
            <span className="text-[#003527] font-medium text-sm flex items-center gap-2">
              {scanProgress!.total > 1
                ? `Scanning ${scanProgress!.current} of ${scanProgress!.total}…`
                : "Identifying items with AI"}{" "}
              <Sparkles className="w-3 h-3 text-[#2b6954]" />
            </span>
            {scanProgress!.total > 1 && (
              <div className="w-40 h-1.5 rounded-full overflow-hidden" style={{ background: "#e4e2de" }}>
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{ background: "#2b6954", width: `${(scanProgress!.current / scanProgress!.total) * 100}%` }}
                />
              </div>
            )}
          </>
        ) : (
          <>
            {icons}
            <div className="text-center">
              <span className="block text-[#003527] font-semibold text-sm mb-0.5">
                {heading}
              </span>
              <span className="block text-[#003527]/60 text-xs">
                {sub}
              </span>
            </div>
          </>
        )}
      </label>

      {scanError && (
        <div role="alert" className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-600 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <p className="flex-1">{scanError}</p>
          <button onClick={() => setScanError(null)} className="shrink-0" aria-label="Dismiss error">
            <X className="w-4 h-4 text-red-400 hover:text-red-600" />
          </button>
        </div>
      )}

      {addedCount !== null && !showSkippedBanner && addedCount > 0 && (
        <div className="bg-green-50 border border-green-200 rounded-xl px-4 py-3 text-sm text-green-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-green-600" />
          <p>Added {addedCount} item{addedCount !== 1 ? "s" : ""} to your pantry.</p>
          <button onClick={() => setAddedCount(null)} className="ml-auto">
            <X className="w-4 h-4 text-green-400 hover:text-green-600" />
          </button>
        </div>
      )}

      {showSkippedBanner && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl px-4 py-3 text-sm text-blue-800 flex items-start gap-2">
          <span className="text-base shrink-0">ⓘ</span>
          <div className="flex-1">
            {addedCount !== null && addedCount > 0 && (
              <p className="font-medium mb-1 text-green-700">
                Added {addedCount} item{addedCount !== 1 ? "s" : ""}.
              </p>
            )}
            <p>
              {skippedItems.length} item{skippedItems.length !== 1 ? "s" : ""}{" "}
              already in pantry {skippedItems.length !== 1 ? "were" : "was"} skipped.
            </p>
            <div className="flex gap-2 mt-2">
              <button
                onClick={addSkippedItems}
                className="px-3 py-1 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700 transition-colors">
                Add all anyway
              </button>
              <button
                onClick={() => setShowSkippedBanner(false)}
                className="px-3 py-1 border border-blue-300 rounded-lg text-xs font-semibold hover:bg-blue-100 transition-colors">
                Dismiss
              </button>
            </div>
          </div>
          <button onClick={() => setShowSkippedBanner(false)} className="shrink-0">
            <X className="w-4 h-4 text-blue-400 hover:text-blue-600" />
          </button>
        </div>
      )}
    </div>
  )
}
