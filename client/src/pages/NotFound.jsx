import { FileQuestion } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

export default function NotFound() {
  const navigate = useNavigate()
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
      <div className="flex flex-col items-center gap-6 text-center">
        <span className="flex h-24 w-24 items-center justify-center rounded-2xl bg-indigo-100 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-300">
          <FileQuestion size={48} />
        </span>
        <h1 className="text-7xl font-black text-slate-800 dark:text-white">404</h1>
        <p className="text-lg font-medium text-slate-500 dark:text-slate-400">
          Page not found
        </p>
        <p className="max-w-md text-sm text-slate-400 dark:text-slate-500">
          The page you are looking for does not exist or has been moved.
        </p>
        <button onClick={() => navigate('/')} className="btn-primary mt-4">
          Go to Dashboard
        </button>
      </div>
    </div>
  )
}
