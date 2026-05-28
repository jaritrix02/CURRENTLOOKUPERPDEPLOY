import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

const PAGE_SIZE = 50

const pageWindow = (currentPage, totalPages) => {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, index) => index + 1)

  const pages = new Set([1, totalPages, currentPage])
  for (let page = currentPage - 2; page <= currentPage + 2; page += 1) {
    if (page > 1 && page < totalPages) pages.add(page)
  }

  return [...pages].sort((a, b) => a - b)
}

export function useRecordPagination(records = [], { pageSize = PAGE_SIZE, resetKey = '' } = {}) {
  const [page, setPage] = useState(1)
  const totalRecords = records.length
  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize))

  useEffect(() => {
    setPage(1)
  }, [resetKey])

  useEffect(() => {
    setPage(prev => Math.min(Math.max(prev, 1), totalPages))
  }, [totalPages])

  const currentPage = Math.min(Math.max(page, 1), totalPages)
  const pageRecords = useMemo(() => {
    const start = (currentPage - 1) * pageSize
    return records.slice(start, start + pageSize)
  }, [records, currentPage, pageSize])

  return {
    page: currentPage,
    pageSize,
    totalPages,
    totalRecords,
    pageRecords,
    setPage,
  }
}

export default function RecordPagination({ page, totalRecords, pageSize = PAGE_SIZE, onPageChange, label = 'records' }) {
  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize))
  const currentPage = Math.min(Math.max(page, 1), totalPages)
  const start = totalRecords === 0 ? 0 : ((currentPage - 1) * pageSize) + 1
  const end = Math.min(currentPage * pageSize, totalRecords)
  const pages = pageWindow(currentPage, totalPages)

  if (totalRecords <= pageSize) {
    return (
      <div className="record-pagination flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 bg-slate-50/80 px-5 py-4 text-[11px] font-black uppercase tracking-widest text-slate-500 backdrop-blur-xl dark:border-white/10 dark:bg-[#101620]/90 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-3">
          <span>Total Records: {totalRecords}</span>
          <span className="text-slate-400">{totalRecords ? `Showing ${start}-${end}` : 'No records'}</span>
        </div>
        <span className="rounded-xl border border-slate-200/80 bg-white/80 px-3 py-2 text-[10px] text-slate-600 shadow-sm dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
          Page {currentPage} of {totalPages}
        </span>
      </div>
    )
  }

  return (
    <div className="record-pagination flex flex-col gap-4 border-t border-slate-200/80 bg-slate-50/80 px-5 py-4 backdrop-blur-xl dark:border-white/10 dark:bg-[#101620]/90 md:flex-row md:items-center md:justify-between">
      <div className="flex flex-wrap items-center gap-3 text-[11px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
        <span>Total Records: {totalRecords}</span>
        <span className="text-slate-400">Showing {start}-{end}</span>
        <span className="text-slate-400">Page {currentPage} of {totalPages}</span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="btn-secondary h-9 px-3 text-[10px]"
          disabled={currentPage === 1}
          onClick={() => onPageChange?.(currentPage - 1)}
        >
          <ChevronLeft size={14} /> Previous
        </button>
        {pages.map((item, index) => {
          const prev = pages[index - 1]
          const showGap = prev && item - prev > 1
          return (
            <span key={item} className="flex items-center gap-2">
              {showGap && <span className="px-1 text-xs font-black text-gray-400">...</span>}
              <button
                type="button"
                className={`h-9 min-w-9 rounded-xl border px-3 text-xs font-black transition-colors ${
                  item === currentPage
                    ? 'border-blue-600 bg-blue-600 text-white shadow-[0_10px_24px_rgba(37,99,235,0.28)]'
                    : 'border-slate-200/80 bg-white/80 text-slate-600 hover:border-blue-300 hover:text-blue-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300'
                }`}
                onClick={() => onPageChange?.(item)}
              >
                {item}
              </button>
            </span>
          )
        })}
        <button
          type="button"
          className="btn-secondary h-9 px-3 text-[10px]"
          disabled={currentPage === totalPages}
          onClick={() => onPageChange?.(currentPage + 1)}
        >
          Next <ChevronRight size={14} />
        </button>
      </div>
    </div>
  )
}
