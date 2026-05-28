import { useEffect, useState, useMemo } from 'react'
import { useSelector } from 'react-redux'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { Modal, PageHeader, Spinner, Empty, FormRow, Badge, CalendarPicker, SearchableSelect, ExcelFilter, ImportButton, ExportButton, RecordPagination, useRecordPagination, HRRegisterPrintTemplate } from '../../components/ui'
import { usePermissions } from '../../hooks/usePermissions'
import { exportToCSV, parseCSV } from '../../utils/exportUtils'
import { GraduationCap, Trash2, Plus, RotateCcw, User, BookOpen, Presentation, History, ShieldCheck, FileText, CheckCircle, XCircle, Clock3, Star, MessageSquare, Printer } from 'lucide-react'

const todayInput = () => new Date().toISOString().slice(0, 10)

const createBlankTraining = () => ({
  employeeId: '',
  title: '',
  type: 'TECHNICAL',
  trainerEmployeeId: '',
  trainer: '',
  learnedFromEmployeeIds: [],
  guideLearnings: {},
  learnedFrom: '',
  learningSummary: '',
  traineeRating: '',
  traineeFeedback: '',
  trainerRatings: {},
  progressPercent: 0,
  startDate: todayInput(),
  endDate: todayInput(),
  status: 'ACTIVE',
  description: ''
})

const normalizeTrainingForm = (item = {}) => ({
  ...createBlankTraining(),
  ...item,
  employeeId: item.employeeId || item.employee?.id || '',
  trainerEmployeeId: item.trainerEmployeeId || '',
  learnedFromEmployeeIds: Array.isArray(item.learnedFromEmployeeIds) ? item.learnedFromEmployeeIds : [],
  guideLearnings: item.guideLearnings && typeof item.guideLearnings === 'object' && !Array.isArray(item.guideLearnings) ? item.guideLearnings : {},
  trainerRatings: item.trainerRatings && typeof item.trainerRatings === 'object' && !Array.isArray(item.trainerRatings) ? item.trainerRatings : {},
  progressPercent: Number.isFinite(Number(item.progressPercent)) ? Math.max(0, Math.min(100, Number(item.progressPercent))) : 0,
  status: item.status || 'ACTIVE'
})

const isTerminalTrainingStatus = (status) => ['COMPLETED', 'FAILED'].includes(String(status || '').toUpperCase())
const isCompletedTrainingStatus = (status) => String(status || '').toUpperCase() === 'COMPLETED'

const clampProgress = (value) => Math.max(0, Math.min(100, Math.round(Number(value) || 0)))
const normalizeLookup = (value) => String(value || '').trim().toLowerCase()
const normalizeCode = (value) => String(value || '').replace(/[\s-]/g, '').trim().toUpperCase()
const splitMultiValue = (value) => String(value || '').split(/[;|,]/).map(item => item.trim()).filter(Boolean)
const getImportValue = (row, keys) => {
  const entries = Object.entries(row || {})
  for (const key of keys) {
    const match = entries.find(([header]) => normalizeLookup(header) === normalizeLookup(key))
    if (match && String(match[1] ?? '').trim()) return String(match[1] ?? '').trim()
  }
  return ''
}
const normalizeImportDate = (value) => {
  const text = String(value || '').trim()
  if (!text) return ''
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text
  const match = text.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/)
  if (match) {
    const [, day, month, year] = match
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  }
  const parsed = new Date(text)
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10)
  return text
}
const formatTrainingDate = (value) => {
  const text = String(value || '').trim()
  if (!text) return '-'
  const date = new Date(text)
  return Number.isNaN(date.getTime()) ? text.slice(0, 10) : date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}
const normalizeTrainingType = (value) => {
  const text = normalizeLookup(value)
  if (['soft_skills', 'soft skills', 'professional skills'].includes(text)) return 'SOFT_SKILLS'
  if (['compliance', 'regulatory compliance'].includes(text)) return 'COMPLIANCE'
  if (['onboarding', 'corporate induction', 'induction'].includes(text)) return 'ONBOARDING'
  return 'TECHNICAL'
}
const normalizeTrainingStatus = (value) => {
  const text = normalizeLookup(value).replace(/[\s-]+/g, '_')
  if (['in_progress', 'inprocess', 'process', 'in_process'].includes(text)) return 'IN_PROGRESS'
  if (['complete', 'completed'].includes(text)) return 'COMPLETED'
  if (['fail', 'failed'].includes(text)) return 'FAILED'
  return 'ACTIVE'
}

const trainingProgress = (item = {}) => {
  const status = String(item.status || 'ACTIVE').toUpperCase()
  if (status === 'COMPLETED') return 100
  return clampProgress(item.progressPercent)
}

const trainingStatusNote = (item = {}) => {
  const status = String(item.status || 'ACTIVE').toUpperCase()
  if (status === 'IN_PROGRESS') return `Training in process hai. Progress ${trainingProgress(item)}% complete mark hai.`
  if (status === 'COMPLETED') return 'Training completed ho chuki hai. Ab trainee trainer rating de sakta hai.'
  if (status === 'FAILED') return 'Training fail mark ho chuki hai. Record locked hai, ab sirf view hoga.'
  return 'Training active hai. Authorized user ise In Process, Complete ya Fail mark kar sakta hai.'
}

function LockedField({ label, value, icon: Icon = FileText }) {
  return (
    <div>
      <label className="label uppercase tracking-widest">{label}</label>
      <div className="relative">
        <Icon size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        <div className="input-field flex min-h-[46px] items-center pl-9 font-black uppercase tracking-tight text-gray-900 dark:text-white">
          {value || '-'}
        </div>
      </div>
    </div>
  )
}

export default function Training() {
  const { user } = useSelector(s => s.auth)
  const { canWrite, canExecute, canImport, canExport, canDeleteSingle, canDeleteMulti } = usePermissions('hr_training')
  const [list, setList] = useState([])
  const [employees, setEmployees] = useState([])
  const [loading, setLoading] = useState(true)
  const [importing, setImporting] = useState(false)
  const [modal, setModal] = useState(false)
  const [form, setForm] = useState(createBlankTraining())
  const [editing, setEditing] = useState(null)
  const [employeeFilterIds, setEmployeeFilterIds] = useState(null)
  const [titleFilterIds, setTitleFilterIds] = useState(null)
  const [trainerFilterIds, setTrainerFilterIds] = useState(null)
  const [recordFilterIds, setRecordFilterIds] = useState(null)
  const [selectedIds, setSelectedIds] = useState([])
  const [guidePicker, setGuidePicker] = useState('')
  const [guideLearning, setGuideLearning] = useState('')
  const [deletePrompt, setDeletePrompt] = useState({ open: false, ids: [], label: '', reason: '' })
  const [ratingPrompt, setRatingPrompt] = useState({ open: false, payload: null, rows: [], average: '' })
  const [printPreview, setPrintPreview] = useState(false)
  const [printRecord, setPrintRecord] = useState(null)

  const employeesById = useMemo(() => new Map(employees.map(emp => [emp.id, emp])), [employees])
  const employeeLookup = useMemo(() => {
    const byCode = new Map()
    const byName = new Map()
    const byEmail = new Map()
    employees.forEach(emp => {
      if (emp.employeeCode) byCode.set(normalizeCode(emp.employeeCode), emp)
      if (emp.name) byName.set(normalizeLookup(emp.name), emp)
      if (emp.email) byEmail.set(normalizeLookup(emp.email), emp)
    })
    return { byCode, byName, byEmail }
  }, [employees])
  const currentUserEmployeeId = useMemo(() => {
    if (user?.employee?.id) return user.employee.id
    const email = String(user?.email || '').trim().toLowerCase()
    const name = String(user?.employee?.name || user?.name || '').trim().toLowerCase()
    const match = employees.find(emp => (
      (email && String(emp.email || '').trim().toLowerCase() === email)
      || (name && String(emp.name || '').trim().toLowerCase() === name)
    ))
    return match?.id || ''
  }, [employees, user])

  const getEmployee = (item) => item.employee || employeesById.get(item.employeeId) || null
  const employeeOptions = useMemo(() => employees
    .filter(emp => emp.isActive || emp.id === form.employeeId || emp.id === form.trainerEmployeeId || form.learnedFromEmployeeIds?.includes(emp.id))
    .map(emp => ({ label: `${emp.employeeCode} - ${emp.name}`, value: emp.id, subLabel: emp.department || emp.designation || '' })),
  [employees, form.employeeId, form.trainerEmployeeId, form.learnedFromEmployeeIds])
  const facilitatorOptions = useMemo(() => employeeOptions.filter(option => option.value !== form.employeeId), [employeeOptions, form.employeeId])
  const guideOptions = useMemo(() => employeeOptions.filter(option =>
    option.value !== form.employeeId
    && option.value !== form.trainerEmployeeId
    && !(form.learnedFromEmployeeIds || []).includes(option.value)
  ), [employeeOptions, form.employeeId, form.trainerEmployeeId, form.learnedFromEmployeeIds])
  const getEmployeeLabelById = (employeeId) => {
    const employee = employeesById.get(employeeId)
    return employee ? `${employee.employeeCode} - ${employee.name}` : ''
  }
  const findEmployeeFromImport = (value) => {
    const text = String(value || '').trim()
    if (!text) return null
    const codeCandidates = [
      text,
      text.split(/\s+-\s+/)[0],
      text.split(/\s+/)[0]
    ].filter(Boolean)
    for (const candidate of codeCandidates) {
      const match = employeeLookup.byCode.get(normalizeCode(candidate))
      if (match) return match
    }
    return employeeLookup.byCode.get(normalizeCode(text))
      || employeeLookup.byEmail.get(normalizeLookup(text))
      || employeeLookup.byName.get(normalizeLookup(text))
      || null
  }
  const getFacilitatorLabel = (item) => item.trainerEmployeeId ? getEmployeeLabelById(item.trainerEmployeeId) || item.trainer : item.trainer
  const getTrainingProviderIds = (item = {}) => [
    item.trainerEmployeeId,
    ...(Array.isArray(item.learnedFromEmployeeIds) ? item.learnedFromEmployeeIds : [])
  ].filter(Boolean)
  const getRatingTargetIds = (item = {}) => Array.from(new Set(getTrainingProviderIds(item).filter(id => id !== item.employeeId)))
  const getRatingTargets = (item = {}) => getRatingTargetIds(item).map(id => ({
    id,
    label: getEmployeeLabelById(id) || id,
    role: id === item.trainerEmployeeId ? 'Lead Facilitator' : 'Guide'
  }))
  const pruneTrainerRatings = (item = {}) => {
    const allowed = new Set(getRatingTargetIds(item))
    return Object.fromEntries(Object.entries(item.trainerRatings || {}).filter(([employeeId]) => allowed.has(employeeId)))
  }
  const trainerRatingsWithDefaults = (item = {}) => {
    const ratings = pruneTrainerRatings(item)
    getRatingTargetIds(item).forEach(employeeId => {
      const current = ratings[employeeId] || {}
      ratings[employeeId] = {
        employeeId,
        employeeName: current.employeeName || getEmployeeLabelById(employeeId),
        ...current,
        rating: Number(current.rating) || 1
      }
    })
    return ratings
  }
  const isTrainingRatingSubmitted = (item = {}) => Boolean(item.ratingSubmittedAt)
  const trainerRatingValues = (item = {}, includeDraft = false) => {
    if (!isCompletedTrainingStatus(item.status)) return []
    if (!includeDraft && !isTrainingRatingSubmitted(item)) return []
    const targetIds = getRatingTargetIds(item)
    const values = targetIds.map(employeeId => Number(item.trainerRatings?.[employeeId]?.rating) || 1)
      .filter(value => Number.isFinite(value) && value > 0)
    const legacy = Number(item.traineeRating)
    if (!values.length && Number.isFinite(legacy) && legacy > 0) values.push(legacy)
    return values
  }
  const trainerFeedbackSummary = (item = {}, includeDraft = false) => {
    if (!includeDraft && !isTrainingRatingSubmitted(item)) return ''
    const feedback = Object.values(item.trainerRatings || {})
      .map(entry => entry?.feedback)
      .filter(Boolean)
    if (!feedback.length && item.traineeFeedback) feedback.push(item.traineeFeedback)
    return feedback.join(' | ')
  }
  const averageTrainerRating = (item = {}, includeDraft = false) => {
    const values = trainerRatingValues(item, includeDraft)
    if (!values.length) return ''
    return Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(1))
  }
  const isCurrentUserTrainingProvider = (item = {}) => {
    const currentEmployeeId = user?.employee?.id
    const currentName = String(user?.employee?.name || user?.name || '').trim().toLowerCase()
    const trainerName = String(item.trainer || '').trim().toLowerCase()
    return Boolean(
      (currentEmployeeId && getTrainingProviderIds(item).includes(currentEmployeeId))
      || (!item.trainerEmployeeId && currentName && trainerName && currentName === trainerName)
    )
  }
  const canSeeTrainingRating = (item = {}) => user?.role === 'ADMIN' || !isCurrentUserTrainingProvider(item)
  const isTrainingTrainee = (item = form) => Boolean(currentUserEmployeeId && item.employeeId === currentUserEmployeeId)
  const ratingLabel = (item = {}) => {
    if (item.ratingPrivate || !canSeeTrainingRating(item)) return 'Private'
    if (!isCompletedTrainingStatus(item.status)) return 'After Complete'
    if (!isTrainingRatingSubmitted(item)) return 'Pending Rating'
    return 'Appraisal Registry'
  }
  const ratingSubmittedNote = (item = {}) => {
    if (!isTrainingRatingSubmitted(item)) return ''
    return 'Rating submit ho gayi hai. Training Registry me rating hidden rahegi aur Appraisal Registry me hi show hogi.'
  }
  const getGuideNames = (item) => {
    const ids = Array.isArray(item.learnedFromEmployeeIds) ? item.learnedFromEmployeeIds : []
    const names = ids.map(getEmployeeLabelById).filter(Boolean)
    return names.length ? names.join(', ') : (item.learnedFrom || '')
  }
  const getGuideLearningText = (item = {}, employeeId) => {
    const value = item.guideLearnings?.[employeeId]
    return typeof value === 'string' ? value.trim() : ''
  }
  const getGuideLearningSummary = (item = {}) => {
    const ids = Array.isArray(item.learnedFromEmployeeIds) ? item.learnedFromEmployeeIds : []
    const lines = ids
      .map(id => {
        const label = getEmployeeLabelById(id)
        const learned = getGuideLearningText(item, id)
        return label && learned ? `${label}: ${learned}` : learned || label
      })
      .filter(Boolean)
    if (lines.length) return lines.join(' | ')
    return item.learningSummary || ''
  }
  const isExistingRecord = Boolean(editing)
  const isLockedRecord = isExistingRecord
  const isStatusLocked = isTerminalTrainingStatus(form.status)
  const canEditTrainingRating = Boolean(
    editing
    && isCompletedTrainingStatus(form.status)
    && canSeeTrainingRating(form)
    && !form.ratingPrivate
    && !isTrainingRatingSubmitted(form)
    && (user?.role === 'ADMIN' || isTrainingTrainee(form))
  )

  const filteredTitleOptions = useMemo(() => {
    let base = list
    if (employeeFilterIds && employeeFilterIds.length > 0) {
      base = base.filter(item => employeeFilterIds.includes(item.employeeId))
    }
    if (trainerFilterIds && trainerFilterIds.length > 0) {
      base = base.filter(i => trainerFilterIds.includes(i.trainer))
    }
    if (recordFilterIds && recordFilterIds.length > 0) {
      base = base.filter(i => recordFilterIds.includes(i.id))
    }
    const titles = Array.from(new Set(base.map(i => i.title)))
    return titles.map(title => ({ 
      label: title, 
      value: title,
      id: list.find(l => l.title === title).id 
    }))
  }, [list, employeeFilterIds, trainerFilterIds, recordFilterIds])

  const filteredTrainerOptions = useMemo(() => {
    let base = list
    if (employeeFilterIds && employeeFilterIds.length > 0) {
      base = base.filter(item => employeeFilterIds.includes(item.employeeId))
    }
    if (titleFilterIds && titleFilterIds.length > 0) {
      base = base.filter(i => titleFilterIds.includes(i.title))
    }
    if (recordFilterIds && recordFilterIds.length > 0) {
      base = base.filter(i => recordFilterIds.includes(i.id))
    }
    const trainers = Array.from(new Set(base.map(i => i.trainer)))
    return trainers.map(trainer => ({ 
      label: trainer, 
      value: trainer,
      id: list.find(l => l.trainer === trainer).id
    }))
  }, [list, employeeFilterIds, titleFilterIds, recordFilterIds])

  const filteredEmployeeOptions = useMemo(() => {
    let base = list
    if (titleFilterIds && titleFilterIds.length > 0) base = base.filter(item => titleFilterIds.includes(item.title))
    if (trainerFilterIds && trainerFilterIds.length > 0) base = base.filter(item => trainerFilterIds.includes(item.trainer))
    if (recordFilterIds && recordFilterIds.length > 0) base = base.filter(item => recordFilterIds.includes(item.id))
    const ids = new Set(base.map(item => item.employeeId).filter(Boolean))
    return employees
      .filter(emp => ids.size === 0 || ids.has(emp.id))
      .map(emp => ({ label: `${emp.employeeCode} - ${emp.name}`, value: emp.id, subLabel: emp.department }))
  }, [employees, list, titleFilterIds, trainerFilterIds, recordFilterIds])

  const filteredRecordOptions = useMemo(() => {
    let base = list
    if (employeeFilterIds && employeeFilterIds.length > 0) base = base.filter(i => employeeFilterIds.includes(i.employeeId))
    if (titleFilterIds && titleFilterIds.length > 0) base = base.filter(i => titleFilterIds.includes(i.title))
    if (trainerFilterIds && trainerFilterIds.length > 0) base = base.filter(i => trainerFilterIds.includes(i.trainer))
    return base.map(item => {
      const employee = getEmployee(item)
      return { label: `${item.title || 'Untitled'} - ${employee?.name || item.trainer || 'Training'}`, value: item.id }
    })
  }, [list, employeeFilterIds, titleFilterIds, trainerFilterIds, employeesById])

  const load = async () => {
    try {
      const [trainingRes, employeeRes] = await Promise.all([
        api.get('/trainings'),
        api.get('/employees?minimal=true')
      ])
      setList((trainingRes.data.data || []).map(normalizeTrainingForm))
      setEmployees(employeeRes.data.data || [])
    } catch (e) {
      toast.error('Failed to load training registry')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const openDeletePrompt = (item) => {
    setDeletePrompt({
      open: true,
      ids: [item.id],
      label: item.title || 'Training Program',
      reason: ''
    })
  }

  const openBulkDeletePrompt = () => {
    if (selectedIds.length === 0) return
    setDeletePrompt({
      open: true,
      ids: selectedIds,
      label: `${selectedIds.length} training programs`,
      reason: ''
    })
  }

  const closeDeletePrompt = () => setDeletePrompt({ open: false, ids: [], label: '', reason: '' })

  const confirmTrainingDelete = async () => {
    const reason = deletePrompt.reason.trim()
    if (deletePrompt.ids.length === 0) return
    if (!reason) return toast.error('Why delete training? Reason mandatory hai')
    const tid = toast.loading('Purging programs...')
    try {
      await Promise.all(deletePrompt.ids.map(id => api.delete(`/trainings/${id}`, { data: { reason } })))
      toast.success('Programs purged successfully', { id: tid })
      setSelectedIds([])
      closeDeletePrompt()
      load()
    } catch (e) {
      toast.error(e.response?.data?.message || 'Purge failed', { id: tid })
    }
  }

  const handleEmployeeSelect = (employeeId) => {
    setForm(current => {
      const guideLearnings = { ...(current.guideLearnings || {}) }
      delete guideLearnings[employeeId]
      const next = {
        ...current,
        employeeId,
        learnedFromEmployeeIds: (current.learnedFromEmployeeIds || []).filter(id => id !== employeeId),
        guideLearnings
      }
      if (next.trainerEmployeeId === employeeId) {
        next.trainerEmployeeId = ''
        next.trainer = ''
      }
      next.trainerRatings = pruneTrainerRatings(next)
      return next
    })
    if (guidePicker === employeeId) setGuidePicker('')
  }

  const handleFacilitatorSelect = (employeeId) => {
    if (employeeId === form.employeeId) {
      toast.error('Lead Facilitator trainee employee se alag hona chahiye')
      return
    }
    const employee = employeesById.get(employeeId)
    setForm(current => {
      const guideLearnings = { ...(current.guideLearnings || {}) }
      delete guideLearnings[employeeId]
      const next = {
        ...current,
        trainerEmployeeId: employeeId,
        trainer: employee?.name || '',
        learnedFromEmployeeIds: (current.learnedFromEmployeeIds || []).filter(id => id !== employeeId),
        guideLearnings
      }
      next.trainerRatings = pruneTrainerRatings(next)
      return next
    })
    if (guidePicker === employeeId) setGuidePicker('')
  }

  const updateTrainerRating = (employeeId, patch) => {
    setForm(current => ({
      ...current,
      trainerRatings: {
        ...(current.trainerRatings || {}),
        [employeeId]: {
          employeeId,
          employeeName: getEmployeeLabelById(employeeId),
          ...(current.trainerRatings?.[employeeId] || {}),
          ...patch
        }
      }
    }))
  }

  const save = async () => {
    if (editing) return toast.error('Created training record view-only hai. Status action use karein.')
    if (!form.employeeId || !form.title || !(form.trainerEmployeeId || form.trainer) || !form.startDate || !form.endDate) return toast.error('Employee, program title, facilitator, and schedule dates are mandatory')
    if (form.trainerEmployeeId === form.employeeId) return toast.error('Lead Facilitator trainee employee se alag hona chahiye')
    if (form.endDate < form.startDate) return toast.error('Conclusion date commencement date se pehle nahi ho sakti')
    const guideIds = Array.isArray(form.learnedFromEmployeeIds) ? Array.from(new Set(form.learnedFromEmployeeIds.filter(Boolean))) : []
    if (guideIds.includes(form.employeeId)) return toast.error('Learned From / Guide me trainee ko self add nahi kar sakte')
    if (guideIds.length === 0) return toast.error('Learned From / Guide me kam se kam ek employee add karein')
    const guideLearnings = Object.fromEntries(guideIds.map(id => [id, getGuideLearningText(form, id)]))
    if (guideIds.some(id => !guideLearnings[id])) return toast.error('Har guide employee ke liye What Employee Learned fill karein')
    const cleanedRatings = trainerRatingsWithDefaults({ ...form, learnedFromEmployeeIds: guideIds })
    const averageRating = averageTrainerRating({ ...form, trainerRatings: cleanedRatings })
    const feedbackSummary = trainerFeedbackSummary({ ...form, trainerRatings: cleanedRatings })
    const payload = normalizeTrainingForm({
      ...form,
      learnedFromEmployeeIds: guideIds,
      guideLearnings,
      trainerRatings: editing ? cleanedRatings : {},
      traineeRating: editing ? averageRating || form.traineeRating : '',
      traineeFeedback: editing ? feedbackSummary || form.traineeFeedback : '',
      learnedFrom: getGuideNames({ ...form, learnedFromEmployeeIds: guideIds }) || form.learnedFrom,
      learningSummary: getGuideLearningSummary({ ...form, learnedFromEmployeeIds: guideIds, guideLearnings }),
      progressPercent: clampProgress(form.progressPercent),
      status: editing ? form.status || 'ACTIVE' : 'ACTIVE'
    })
    const tid = toast.loading('Syncing program...')
    try {
      if (editing) await api.put(`/trainings/${editing}`, payload)
      else await api.post('/trainings', payload)
      toast.success(editing ? 'Program revised' : 'Program scheduled', { id: tid })
      setModal(false); load()
    } catch (e) { toast.error(e.response?.data?.message || 'Sync failed', { id: tid }) }
  }

  const updateProgramStatus = async (item, status, progressPercent = item.progressPercent) => {
    if (!canExecute) return toast.error('Status update permission required')
    if (isTerminalTrainingStatus(item.status)) return toast.error('Completed/failed training record locked hai')
    const labels = { IN_PROGRESS: 'In Process', COMPLETED: 'Complete', FAILED: 'Fail', ACTIVE: 'Active' }
    if (!confirm(`Mark "${item.title}" as ${labels[status] || status}?`)) return
    const tid = toast.loading('Updating training status...')
    try {
      const statusUpdatedAt = new Date().toISOString()
      const nextProgress = status === 'COMPLETED'
        ? 100
        : status === 'IN_PROGRESS'
          ? clampProgress(progressPercent)
          : clampProgress(item.progressPercent)
      await api.put(`/trainings/${item.id}/status`, {
        status,
        progressPercent: nextProgress,
        statusUpdatedAt
      })
      toast.success(`Training marked ${labels[status] || status}`, { id: tid })
      setList((current) =>
        current.map((record) =>
          record.id === item.id ? normalizeTrainingForm({ ...record, status, progressPercent: nextProgress, statusUpdatedAt }) : record
        )
      )
      if (editing === item.id) {
        setForm((current) => normalizeTrainingForm({ ...current, status, progressPercent: nextProgress, statusUpdatedAt }))
      }
    } catch (e) {
      toast.error(e.response?.data?.message || 'Status update failed', { id: tid })
    }
  }

  const closeRatingPrompt = () => setRatingPrompt({ open: false, payload: null, rows: [], average: '' })

  const buildTrainingRatingPayload = () => {
    const cleanedRatings = trainerRatingsWithDefaults(form)
    return {
      trainerRatings: cleanedRatings,
      traineeRating: averageTrainerRating({ ...form, trainerRatings: cleanedRatings }, true),
      traineeFeedback: trainerFeedbackSummary({ ...form, trainerRatings: cleanedRatings }, true)
    }
  }

  const openTrainingRatingPrompt = () => {
    if (!editing) return
    if (!isCompletedTrainingStatus(form.status)) return toast.error('Training complete hone ke baad hi rating save hogi')
    if (!canEditTrainingRating) return toast.error('Rating sirf training lene wala user de sakta hai')
    const payload = buildTrainingRatingPayload()
    const rows = getRatingTargets(form).map(target => ({
      ...target,
      rating: Number(payload.trainerRatings?.[target.id]?.rating) || 1,
      feedback: payload.trainerRatings?.[target.id]?.feedback || ''
    }))
    setRatingPrompt({
      open: true,
      payload,
      rows,
      average: payload.traineeRating || 1
    })
  }

  const confirmTrainingRating = async () => {
    if (!editing || !ratingPrompt.payload) return
    const tid = toast.loading('Saving training rating...')
    try {
      const response = await api.put(`/trainings/${editing}/rating`, ratingPrompt.payload)
      const updated = normalizeTrainingForm(response.data.data || { ...form, ...ratingPrompt.payload, ratingSubmittedAt: new Date().toISOString() })
      setForm(updated)
      setList(current => current.map(record => record.id === editing ? updated : record))
      closeRatingPrompt()
      toast.success('Rating Appraisal Registry me submit ho gayi', { id: tid })
    } catch (e) {
      toast.error(e.response?.data?.message || 'Rating save failed', { id: tid })
    }
  }

  const updateProgramProgress = async () => {
    if (!editing) return
    if (!canExecute) return toast.error('Progress update permission required')
    if (isTerminalTrainingStatus(form.status)) return toast.error('Completed/failed training record locked hai')
    if (String(form.status || '').toUpperCase() !== 'IN_PROGRESS') return toast.error('Progress only In Process training par update hoga')
    const progressPercent = clampProgress(form.progressPercent)
    const nextStatus = progressPercent >= 100 ? 'COMPLETED' : 'IN_PROGRESS'
    const tid = toast.loading('Saving training progress...')
    try {
      const statusUpdatedAt = new Date().toISOString()
      await api.put(`/trainings/${editing}/status`, {
        status: nextStatus,
        progressPercent,
        statusUpdatedAt
      })
      setList((current) =>
        current.map((record) =>
          record.id === editing ? normalizeTrainingForm({ ...record, status: nextStatus, progressPercent, statusUpdatedAt }) : record
        )
      )
      setForm((current) => normalizeTrainingForm({ ...current, status: nextStatus, progressPercent, statusUpdatedAt }))
      toast.success(progressPercent >= 100 ? 'Progress 100% complete. Training auto completed.' : `Progress ${progressPercent}% saved`, { id: tid })
    } catch (e) {
      toast.error(e.response?.data?.message || 'Progress save failed', { id: tid })
    }
  }

  const addGuideEmployee = () => {
    if (isLockedRecord) return
    if (!guidePicker) return toast.error('Guide employee select karein')
    if (guidePicker === form.employeeId) return toast.error('Learned From / Guide me self add nahi kar sakte')
    if (guidePicker === form.trainerEmployeeId) return toast.error('Lead Facilitator already selected hai')
    if (form.learnedFromEmployeeIds?.includes(guidePicker)) return toast.error('Ye guide already add hai')
    const learned = guideLearning.trim()
    if (!learned) return toast.error('What Employee Learned fill karein')
    setForm(current => {
      const next = {
        ...current,
        learnedFromEmployeeIds: [...(current.learnedFromEmployeeIds || []), guidePicker],
        guideLearnings: {
          ...(current.guideLearnings || {}),
          [guidePicker]: learned
        }
      }
      next.trainerRatings = pruneTrainerRatings(next)
      return next
    })
    setGuidePicker('')
    setGuideLearning('')
  }

  const removeGuideEmployee = (employeeId) => {
    if (isLockedRecord) return
    setForm(current => {
      const guideLearnings = { ...(current.guideLearnings || {}) }
      delete guideLearnings[employeeId]
      const next = {
        ...current,
        learnedFromEmployeeIds: (current.learnedFromEmployeeIds || []).filter(id => id !== employeeId),
        guideLearnings
      }
      next.trainerRatings = pruneTrainerRatings(next)
      return next
    })
  }

  const filtered = list.filter(item => {
    const matchesEmployee = employeeFilterIds === null || employeeFilterIds.includes(item.employeeId)
    const matchesTitle = titleFilterIds === null || titleFilterIds.includes(item.title)
    const matchesTrainer = trainerFilterIds === null || trainerFilterIds.includes(item.trainer)
    const matchesExcel = recordFilterIds === null || recordFilterIds.includes(item.id)
    return matchesEmployee && matchesTitle && matchesTrainer && matchesExcel
  })
  const trainingPagination = useRecordPagination(filtered, {
    resetKey: JSON.stringify({ employeeFilterIds, titleFilterIds, trainerFilterIds, recordFilterIds })
  })
  const pagedTrainings = trainingPagination.pageRecords

  const handleExport = () => {
    if (filtered.length === 0) return toast.error('Training Registry me export ke liye record nahi hai')
    const rows = filtered.map(t => {
      const employee = getEmployee(t)
      const facilitator = employeesById.get(t.trainerEmployeeId)
      const guideIds = Array.isArray(t.learnedFromEmployeeIds) ? t.learnedFromEmployeeIds : []
      return {
        traineeCode: employee?.employeeCode || '',
        traineeName: employee?.name || '',
        title: t.title || '',
        type: t.type || '',
        facilitatorCode: facilitator?.employeeCode || '',
        facilitatorName: facilitator?.name || t.trainer || '',
        guideCodes: guideIds.map(id => employeesById.get(id)?.employeeCode || id).join(';'),
        guideNames: getGuideNames(t),
        learned: getGuideLearningSummary(t),
        startDate: t.startDate || '',
        endDate: t.endDate || '',
        progressPercent: trainingProgress(t),
        status: t.status || '',
        objectives: t.description || '',
        ratingStatus: ratingLabel(t),
        ratingSubmittedAt: t.ratingSubmittedAt || ''
      }
    })
    exportToCSV(rows, `Training_Registry_${new Date().toISOString().slice(0, 10)}`, [
      { label: 'Trainee Employee Code', key: 'traineeCode' },
      { label: 'Trainee Employee Name', key: 'traineeName' },
      { label: 'Program Title', key: 'title' },
      { label: 'Program Category', key: 'type' },
      { label: 'Lead Facilitator Employee Code', key: 'facilitatorCode' },
      { label: 'Lead Facilitator Name', key: 'facilitatorName' },
      { label: 'Learned From / Guide Employee Codes', key: 'guideCodes' },
      { label: 'Learned From / Guide Names', key: 'guideNames' },
      { label: 'What Employee Learned', key: 'learned' },
      { label: 'Commencement Date', key: 'startDate' },
      { label: 'Conclusion Date', key: 'endDate' },
      { label: 'Progress Percent', key: 'progressPercent' },
      { label: 'Registry Audit Status', key: 'status' },
      { label: 'Program Scope & Objectives', key: 'objectives' },
      { label: 'Rating Status', key: 'ratingStatus' },
      { label: 'Rating Submitted At', key: 'ratingSubmittedAt' }
    ])
    toast.success('Registry data exported')
  }

  const buildTrainingImportPayload = (row, index) => {
    const rowNumber = index + 2
    const traineeValue = getImportValue(row, ['Trainee Employee Code', 'Employee Code', 'Trainee Employee Name', 'Employee Name'])
    const facilitatorValue = getImportValue(row, ['Lead Facilitator Employee Code', 'Lead Facilitator Name', 'Trainer Employee Code', 'Trainer Name'])
    const guideValue = getImportValue(row, ['Learned From / Guide Employee Codes', 'Learned From Employee Code', 'Guide Employee Codes', 'Guide Employee Code', 'Learned From / Guide Names'])
    const trainee = findEmployeeFromImport(traineeValue)
    const facilitator = findEmployeeFromImport(facilitatorValue)
    if (!trainee) throw new Error(`Row ${rowNumber}: Trainee Employee Code/Name "${traineeValue || '-'}" employee master me nahi mila`)
    if (!facilitator) throw new Error(`Row ${rowNumber}: Lead Facilitator "${facilitatorValue || '-'}" employee master me nahi mila`)
    if (facilitator.id === trainee.id) throw new Error(`Row ${rowNumber}: Lead Facilitator trainee se alag hona chahiye`)

    const title = getImportValue(row, ['Program Title', 'Training Title', 'Title'])
    if (!title) throw new Error(`Row ${rowNumber}: Program Title mandatory hai`)
    const startDate = normalizeImportDate(getImportValue(row, ['Commencement Date', 'Start Date', 'Training Start Date']))
    const endDate = normalizeImportDate(getImportValue(row, ['Conclusion Date', 'End Date', 'Training End Date']))
    if (!startDate || !endDate) throw new Error(`Row ${rowNumber}: Commencement Date aur Conclusion Date mandatory hai`)
    if (endDate < startDate) throw new Error(`Row ${rowNumber}: Conclusion Date commencement date se pehle nahi ho sakti`)

    const guideCodes = splitMultiValue(guideValue)
    if (!guideCodes.length) throw new Error(`Row ${rowNumber}: Learned From / Guide me kam se kam ek employee code add karein`)
    const guides = guideCodes.map(value => {
      const guide = findEmployeeFromImport(value)
      if (!guide) throw new Error(`Row ${rowNumber}: Guide employee "${value}" employee master me nahi mila`)
      if (guide.id === trainee.id) throw new Error(`Row ${rowNumber}: Learned From / Guide me self add nahi kar sakte`)
      if (guide.id === facilitator.id) throw new Error(`Row ${rowNumber}: Lead Facilitator ko Learned From / Guide me dobara add nahi kar sakte`)
      return guide
    })
    const uniqueGuides = Array.from(new Map(guides.map(guide => [guide.id, guide])).values())
    const learnedValues = splitMultiValue(getImportValue(row, ['What Employee Learned', 'Learning Summary', 'Guide Learning', 'What Learned']))
    const fallbackLearned = getImportValue(row, ['What Employee Learned', 'Learning Summary', 'Guide Learning', 'What Learned'])
    if (!fallbackLearned) throw new Error(`Row ${rowNumber}: What Employee Learned mandatory hai`)
    const guideLearnings = Object.fromEntries(uniqueGuides.map((guide, guideIndex) => [
      guide.id,
      learnedValues[guideIndex] || fallbackLearned
    ]))

    const next = normalizeTrainingForm({
      employeeId: trainee.id,
      title,
      type: normalizeTrainingType(getImportValue(row, ['Program Category', 'Program Type', 'Training Type'])),
      trainerEmployeeId: facilitator.id,
      trainer: facilitator.name || '',
      learnedFromEmployeeIds: uniqueGuides.map(guide => guide.id),
      guideLearnings,
      learnedFrom: uniqueGuides.map(guide => `${guide.employeeCode} - ${guide.name}`).join(', '),
      learningSummary: uniqueGuides.map(guide => `${guide.employeeCode}: ${guideLearnings[guide.id]}`).join(' | '),
      startDate,
      endDate,
      progressPercent: clampProgress(getImportValue(row, ['Progress Percent', 'Progress %'])),
      status: normalizeTrainingStatus(getImportValue(row, ['Registry Audit Status', 'Status'])),
      description: getImportValue(row, ['Program Scope & Objectives', 'Program Scope', 'Objectives', 'Description'])
    })
    next.trainerRatings = {}
    return next
  }

  const handleImport = async (file) => {
    if (!file || importing) return
    if (!file.name.toLowerCase().endsWith('.csv')) return toast.error('Training Registry import ke liye CSV file upload karein')
    setImporting(true)
    try {
      const rows = (await parseCSV(file)).filter(row => Object.values(row).some(value => String(value || '').trim()))
      if (!rows.length) throw new Error('CSV file empty hai')
      const payloads = rows.map(buildTrainingImportPayload)
      const duplicate = payloads.find((payload, index) => payloads.some((other, otherIndex) =>
        otherIndex < index
        && other.employeeId === payload.employeeId
        && normalizeLookup(other.title) === normalizeLookup(payload.title)
        && other.startDate === payload.startDate
      ))
      if (duplicate) throw new Error(`CSV me duplicate training row hai: ${duplicate.title}`)
      const tid = toast.loading('Importing training registry...')
      try {
        await Promise.all(payloads.map(payload => api.post('/trainings/import', payload)))
        toast.success(`${payloads.length} training record import ho gaye`, { id: tid })
        load()
      } catch (e) {
        toast.error(e.response?.data?.message || 'Training import failed', { id: tid })
      }
    } catch (e) {
      toast.error(e.message || 'CSV file import nahi ho payi')
    } finally {
      setImporting(false)
    }
  }
  const trainingPrintSummary = [
    { label: 'Records', value: filtered.length },
    { label: 'Active', value: filtered.filter(item => String(item.status || '').toUpperCase() === 'ACTIVE').length },
    { label: 'In Process', value: filtered.filter(item => String(item.status || '').toUpperCase() === 'IN_PROGRESS').length },
    { label: 'Completed', value: filtered.filter(item => String(item.status || '').toUpperCase() === 'COMPLETED').length },
  ]
  const trainingPrintColumns = [
    { label: 'Employee', key: item => {
      const employee = getEmployee(item)
      return `${employee?.employeeCode || '-'} - ${employee?.name || '-'}`
    } },
    { label: 'Program', key: 'title' },
    { label: 'Category', key: 'type' },
    { label: 'Lead Facilitator', key: item => getFacilitatorLabel(item) },
    { label: 'Learned From / Guide', key: item => getGuideNames(item) || '-' },
    { label: 'Progress', key: item => `${trainingProgress(item)}%`, align: 'center' },
    { label: 'Status', key: 'status', align: 'center' },
    { label: 'Start', key: item => formatTrainingDate(item.startDate) },
    { label: 'End', key: item => formatTrainingDate(item.endDate) },
  ]

  return (
    <div className="record-page-shell">
      <PageHeader 
        title="Training Registry" 
        subtitle="Industrial-grade professional development monitoring, technical certifications, and compliance mandates."
        icon={<GraduationCap size={24} className="text-indigo-600" />}
        actions={<div className="flex gap-3">
          <button className="btn-secondary h-[42px]" onClick={() => setPrintPreview(true)}>
            <Printer size={14} /> Print Preview
          </button>
          {canExport && <ExportButton onClick={handleExport} />}
          {canImport && <ImportButton onFileSelect={handleImport} accept=".csv" label="Import CSV" loading={importing} />}
          {canDeleteMulti && selectedIds.length > 0 && (
            <button className="btn-secondary text-rose-600 border-rose-100 bg-rose-50 hover:bg-rose-600 hover:text-white h-[42px]" onClick={openBulkDeletePrompt}>
              <Trash2 size={14} /> Batch Purge ({selectedIds.length})
            </button>
          )}
          {canWrite && <button className="btn-primary h-[42px]" onClick={() => { setForm(createBlankTraining()); setEditing(null); setGuidePicker(''); setGuideLearning(''); setModal(true) }}><Plus size={14} /> Schedule Program</button>}
        </div>} 
      />

      <div className="card p-4">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4 items-end">
          <ExcelFilter
            label="Employee"
            options={filteredEmployeeOptions}
            value={employeeFilterIds}
            onChange={setEmployeeFilterIds}
            placeholder="All Employees"
          />
          <ExcelFilter
            label="Program Title"
            options={filteredTitleOptions}
            value={titleFilterIds}
            valueKey="value"
            onChange={setTitleFilterIds}
            placeholder="All Programs"
          />
          <ExcelFilter
            label="Lead Trainer"
            options={filteredTrainerOptions}
            value={trainerFilterIds}
            valueKey="value"
            onChange={setTrainerFilterIds}
            placeholder="All Trainers"
          />
          <ExcelFilter
            label="Program Filter"
            options={filteredRecordOptions}
            value={recordFilterIds}
            onChange={setRecordFilterIds}
            placeholder="Search Registry"
          />
          <button onClick={() => { setEmployeeFilterIds(null); setTitleFilterIds(null); setTrainerFilterIds(null); setRecordFilterIds(null) }} className="btn-secondary px-6 h-[42px] w-full"><RotateCcw size={14} /> Reset Registry Filters</button>
        </div>
      </div>

      {loading ? <Spinner /> : (
        <div className="record-table-card card overflow-hidden">
          <div className="overflow-x-auto custom-scrollbar">
            <table className="min-w-[1540px] w-full text-left border-collapse">
              <thead className="bg-gray-50 dark:bg-gray-800">
                <tr>
                  {canDeleteMulti && (
                    <th className="px-6 py-4 w-10">
                      <input type="checkbox" className="accent-indigo-600 w-4 h-4 rounded cursor-pointer" onChange={e => setSelectedIds(e.target.checked ? pagedTrainings.map(i => i.id) : [])} checked={pagedTrainings.length > 0 && pagedTrainings.every(item => selectedIds.includes(item.id))} />
                    </th>
                  )}
                  <th className="px-6 py-4 text-[10px] font-black text-gray-500 dark:text-gray-400 uppercase tracking-widest border-b dark:border-gray-700">Employee</th>
                  <th className="px-6 py-4 text-[10px] font-black text-gray-500 dark:text-gray-400 uppercase tracking-widest border-b dark:border-gray-700">Program Detail</th>
                  <th className="px-6 py-4 text-[10px] font-black text-gray-500 dark:text-gray-400 uppercase tracking-widest border-b dark:border-gray-700">Trainer Context</th>
                  <th className="px-6 py-4 text-[10px] font-black text-gray-500 dark:text-gray-400 uppercase tracking-widest border-b dark:border-gray-700">Trainee Rating</th>
                  <th className="px-6 py-4 text-[10px] font-black text-gray-500 dark:text-gray-400 uppercase tracking-widest border-b dark:border-gray-700">Learning Notes</th>
                  <th className="px-6 py-4 text-[10px] font-black text-gray-500 dark:text-gray-400 uppercase tracking-widest border-b dark:border-gray-700">Schedule Portfolio</th>
                  <th className="px-6 py-4 text-[10px] font-black text-gray-500 dark:text-gray-400 uppercase tracking-widest border-b dark:border-gray-700">Status</th>
                  <th className="px-6 py-4 text-right text-[10px] font-black text-gray-500 dark:text-gray-400 uppercase tracking-widest border-b dark:border-gray-700">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-700 bg-white dark:bg-gray-800">
                {filtered.length === 0 ? (
                  <tr><td colSpan={canDeleteMulti ? 9 : 8}><Empty /></td></tr>
                ) : pagedTrainings.map(item => {
                  const employee = getEmployee(item)
                  return (
                      <tr key={item.id} data-record-id={item.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors group">
                    {canDeleteMulti && (
                      <td className="px-6 py-4">
                        <input type="checkbox" className="accent-indigo-600 w-4 h-4 rounded cursor-pointer" checked={selectedIds.includes(item.id)} onChange={() => setSelectedIds(p => p.includes(item.id) ? p.filter(i => i !== item.id) : [...p, item.id])} />
                      </td>
                    )}
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center text-gray-400 group-hover:bg-indigo-50 group-hover:text-indigo-600 transition-colors">
                          <User size={14} />
                        </div>
                        <div className="flex flex-col">
                          <span className="text-xs font-black text-gray-900 dark:text-white uppercase tracking-tight">{employee?.name || 'Unassigned'}</span>
                          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">{employee?.employeeCode || '-'} {employee?.department ? `- ${employee.department}` : ''}</span>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center text-gray-400 group-hover:bg-indigo-50 group-hover:text-indigo-600 transition-colors border border-transparent group-hover:border-indigo-100 dark:group-hover:border-indigo-900">
                          <BookOpen size={14} />
                        </div>
                        <div className="flex flex-col">
                          <span className="text-xs font-black text-gray-900 dark:text-white uppercase tracking-tight">{item.title}</span>
                          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">{item.type}</span>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2 text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-tight">
                        <Presentation size={12} className="text-indigo-500" /> {getFacilitatorLabel(item)}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col gap-1">
                        <div className="inline-flex w-fit items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-amber-700 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300">
                          <Star size={12} className={isTrainingRatingSubmitted(item) && canSeeTrainingRating(item) && !item.ratingPrivate ? 'fill-current' : ''} />
                          {ratingLabel(item)}
                        </div>
                        {isTrainingRatingSubmitted(item) && canSeeTrainingRating(item) && !item.ratingPrivate && (
                          <span className="max-w-[180px] truncate text-[10px] font-bold text-gray-400">Submitted to Appraisal</span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col gap-1">
                        <span className="text-[10px] font-black uppercase tracking-widest text-gray-700 dark:text-gray-300">{getGuideNames(item) || '-'}</span>
                        <span className="max-w-[220px] truncate text-[10px] font-bold text-gray-400">{getGuideLearningSummary(item) || item.description || '-'}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-center gap-2 text-[10px] font-black text-gray-700 dark:text-gray-300 uppercase tracking-widest">
                          <History size={12} className="text-indigo-500" /> {new Date(item.startDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                        </div>
                        <span className="text-[9px] font-bold text-gray-400 uppercase tracking-tighter italic">TO {new Date(item.endDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
                        {String(item.status || '').toUpperCase() === 'IN_PROGRESS' && (
                          <div className="mt-1 w-40">
                            <div className="flex items-center justify-between text-[9px] font-black uppercase tracking-widest text-indigo-500">
                              <span>Progress</span>
                              <span>{trainingProgress(item)}%</span>
                            </div>
                            <div className="mt-1 h-1.5 rounded-full bg-slate-200 dark:bg-white/10">
                              <div className="h-full rounded-full bg-indigo-500" style={{ width: `${trainingProgress(item)}%` }} />
                            </div>
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4"><Badge status={item.status} /></td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex justify-end gap-2">
                        <button onClick={() => setPrintRecord(item)} className="btn-secondary py-1.5 px-3 text-[10px] font-black uppercase tracking-widest h-9" title="Print Preview"><Printer size={14} /></button>
                        <button onClick={() => { setForm(normalizeTrainingForm(item)); setEditing(item.id); setGuidePicker(''); setGuideLearning(''); setModal(true) }} className="btn-secondary py-1.5 px-3 text-[10px] font-black uppercase tracking-widest h-9" title="View Program"><FileText size={14} /></button>
                        {canDeleteSingle && <button onClick={() => openDeletePrompt(item)} className="btn-secondary py-1.5 px-3 text-[10px] font-black text-rose-600 border-rose-100 bg-rose-50 hover:bg-rose-600 hover:text-white uppercase tracking-widest h-9" title="Purge Record"><Trash2 size={14} /></button>}
                      </div>
                    </td>
                  </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <RecordPagination
            page={trainingPagination.page}
            totalRecords={trainingPagination.totalRecords}
            pageSize={trainingPagination.pageSize}
            onPageChange={trainingPagination.setPage}
          />
        </div>
      )}

      <Modal open={modal} onClose={() => setModal(false)} title={editing ? 'View Training Protocol' : 'Schedule Strategic Development'} size="xl">
        <div className="space-y-6 py-6">
          {isLockedRecord ? (
            <LockedField label="Employee Select *" value={getEmployeeLabelById(form.employeeId)} icon={User} />
          ) : (
            <SearchableSelect
              label="Employee Select *"
              options={employeeOptions}
              value={form.employeeId}
              onChange={handleEmployeeSelect}
              placeholder="Search employee..."
              openOnFocus={false}
            />
          )}
          <FormRow cols={2}>
            <div>
              <label className="label uppercase tracking-widest">Program Title *</label>
              <div className="relative">
                <BookOpen size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input type="text" className="input-field pl-9 font-black uppercase tracking-tight" value={form.title} readOnly={isLockedRecord} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="e.g. TECHNICAL COMPLIANCE MODULE" />
              </div>
            </div>
            {isLockedRecord ? (
              <LockedField label="Lead Facilitator *" value={getFacilitatorLabel(form)} icon={Presentation} />
            ) : (
              <SearchableSelect
                label="Lead Facilitator *"
                options={facilitatorOptions}
                value={form.trainerEmployeeId}
                onChange={handleFacilitatorSelect}
                placeholder="Select facilitator employee..."
                openOnFocus={false}
              />
            )}
          </FormRow>
          {isLockedRecord ? (
            <LockedField label="Program Category *" value={form.type} icon={BookOpen} />
          ) : (
            <SearchableSelect
              label="Program Category *"
              options={[{ label: 'TECHNICAL AUDIT', value: 'TECHNICAL' }, { label: 'PROFESSIONAL SKILLS', value: 'SOFT_SKILLS' }, { label: 'REGULATORY COMPLIANCE', value: 'COMPLIANCE' }, { label: 'CORPORATE INDUCTION', value: 'ONBOARDING' }]}
              value={form.type}
              onChange={v => setForm({ ...form, type: v })}
              openOnFocus={false}
            />
          )}
          <FormRow cols={2}>
            {isLockedRecord ? (
              <LockedField label="Commencement Date *" value={form.startDate ? new Date(form.startDate).toLocaleDateString('en-IN') : '-'} icon={History} />
            ) : (
              <CalendarPicker label="Commencement Date *" value={form.startDate} onChange={v => setForm({ ...form, startDate: v })} />
            )}
            {isLockedRecord ? (
              <LockedField label="Conclusion Date *" value={form.endDate ? new Date(form.endDate).toLocaleDateString('en-IN') : '-'} icon={History} />
            ) : (
              <CalendarPicker label="Conclusion Date *" value={form.endDate} onChange={v => setForm({ ...form, endDate: v })} />
            )}
          </FormRow>
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-500/20 dark:bg-emerald-500/10">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="label uppercase tracking-widest">Registry Audit Status</p>
                <div className="mt-2"><Badge status={form.status || 'ACTIVE'} /></div>
                <p className="mt-3 text-[11px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-200">{trainingStatusNote(form)}</p>
                {String(form.status || '').toUpperCase() === 'IN_PROGRESS' && (
                  <div className="mt-4 max-w-sm rounded-2xl border border-emerald-300/70 bg-white/70 p-3 dark:border-emerald-400/20 dark:bg-black/15">
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <label className="text-[10px] font-black uppercase tracking-widest text-emerald-800 dark:text-emerald-200">Progress Rate (%)</label>
                      <span className="text-sm font-black text-emerald-700 dark:text-emerald-200">{trainingProgress(form)}%</span>
                    </div>
                    <div className="grid grid-cols-[minmax(0,1fr)_88px] gap-2">
                      <input
                        type="range"
                        min="0"
                        max="100"
                        step="10"
                        value={trainingProgress(form)}
                        disabled={!editing || !canExecute || isStatusLocked}
                        onChange={e => setForm(current => ({ ...current, progressPercent: clampProgress(e.target.value) }))}
                        className="accent-emerald-600"
                      />
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="10"
                        value={trainingProgress(form)}
                        disabled={!editing || !canExecute || isStatusLocked}
                        onChange={e => setForm(current => ({ ...current, progressPercent: clampProgress(e.target.value) }))}
                        className="input-field h-9 px-3 text-center text-xs font-black"
                      />
                    </div>
                    {editing && canExecute && !isStatusLocked && (
                      <button type="button" className="btn-secondary mt-3 h-9 w-full justify-center text-[10px] text-emerald-700" onClick={updateProgramProgress}>
                        {trainingProgress(form) >= 100 ? 'Complete Training' : 'Save Progress'}
                      </button>
                    )}
                  </div>
                )}
              </div>
              {editing && canExecute && !isStatusLocked && (
                <div className="flex flex-wrap gap-2">
                  {form.status !== 'IN_PROGRESS' && <button className="btn-secondary text-indigo-600" onClick={() => updateProgramStatus({ ...form, id: editing }, 'IN_PROGRESS')}><Clock3 size={14} /> In Process</button>}
                  {form.status !== 'COMPLETED' && <button className="btn-secondary text-emerald-600" onClick={() => updateProgramStatus({ ...form, id: editing }, 'COMPLETED')}><CheckCircle size={14} /> Complete</button>}
                  {form.status !== 'FAILED' && <button className="btn-secondary text-rose-600" onClick={() => updateProgramStatus({ ...form, id: editing }, 'FAILED')}><XCircle size={14} /> Fail</button>}
                </div>
              )}
            </div>
          </div>
          <div>
            <label className="label uppercase tracking-widest">Learned From / Guide *</label>
            {isLockedRecord ? (
              <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-3 dark:border-white/10 dark:bg-[#0d121b]">
                {(form.learnedFromEmployeeIds || []).length ? (form.learnedFromEmployeeIds || []).map(id => (
                  <div key={id} className="mb-2 last:mb-0 rounded-xl border border-slate-200/80 bg-slate-50/80 p-3 dark:border-white/10 dark:bg-white/5">
                    <p className="text-[10px] font-black uppercase tracking-widest text-slate-900 dark:text-white">{getEmployeeLabelById(id)}</p>
                    <p className="mt-1 text-[11px] font-bold text-slate-500 dark:text-slate-400">{getGuideLearningText(form, id) || '-'}</p>
                  </div>
                )) : <span className="text-[10px] font-bold uppercase tracking-widest text-gray-400">No guide selected</span>}
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-white/10 dark:bg-white/5">
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.25fr)_112px]">
                  <SearchableSelect
                    options={guideOptions}
                    value={guidePicker}
                    onChange={setGuidePicker}
                    placeholder="Select guide employee..."
                    openOnFocus={false}
                  />
                  <div className="relative">
                    <ShieldCheck size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                    <input
                      type="text"
                      className="input-field h-[46px] pl-9 font-bold"
                      value={guideLearning}
                      onChange={e => setGuideLearning(e.target.value)}
                      placeholder="What employee learned from this guide..."
                    />
                  </div>
                  <button type="button" className="btn-secondary h-[46px] w-full justify-center px-4" onClick={addGuideEmployee}><Plus size={14} /> Add</button>
                </div>
                <div className="mt-3 grid min-h-[64px] grid-cols-1 gap-2 rounded-2xl border border-slate-200/80 bg-white/80 p-3 dark:border-white/10 dark:bg-[#0d121b] md:grid-cols-2">
                  {(form.learnedFromEmployeeIds || []).length ? (form.learnedFromEmployeeIds || []).map(id => (
                    <button key={id} type="button" onClick={() => removeGuideEmployee(id)} className="max-w-full rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-left transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 dark:border-indigo-500/20 dark:bg-indigo-500/10 dark:text-indigo-300 dark:hover:border-rose-500/30 dark:hover:bg-rose-500/10 dark:hover:text-rose-300">
                      <span className="block truncate text-[10px] font-black uppercase tracking-widest">{getEmployeeLabelById(id)} x</span>
                      <span className="mt-1 block truncate text-[10px] font-bold normal-case tracking-normal text-slate-500 dark:text-slate-400">{getGuideLearningText(form, id)}</span>
                    </button>
                  )) : <span className="flex min-h-[36px] items-center px-2 text-[10px] font-bold uppercase tracking-widest text-gray-400">No guide selected. At least one employee is required.</span>}
                </div>
              </div>
            )}
          </div>
          <div>
            <label className="label uppercase tracking-widest">Trainee Rating For Trainers</label>
            {form.ratingPrivate || !canSeeTrainingRating(form) ? (
              <div className="input-field flex min-h-[54px] items-center pl-4 font-black uppercase tracking-tight text-gray-900 dark:text-white">Private</div>
            ) : !isCompletedTrainingStatus(form.status) ? (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-[11px] font-black uppercase tracking-wider text-amber-700 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-200">
                Training complete hone ke baad hi trainee rating de payega.
              </div>
            ) : isTrainingRatingSubmitted(form) ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-[11px] font-black uppercase tracking-wider text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-200">
                {ratingSubmittedNote(form)}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {getRatingTargets(form).length ? getRatingTargets(form).map(target => (
                  <div key={target.id} className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-white/10 dark:bg-white/5">
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-[10px] font-black uppercase tracking-widest text-slate-900 dark:text-white">{target.label}</p>
                        <p className="mt-1 text-[9px] font-bold uppercase tracking-widest text-slate-400">{target.role}</p>
                      </div>
                      <Star size={15} className="text-amber-500" />
                    </div>
                    {canEditTrainingRating ? (
                      <div className="space-y-3">
                        <SearchableSelect
                          options={[1, 2, 3, 4, 5].map(value => ({ label: `${value} Star${value > 1 ? 's' : ''}`, value }))}
                          value={form.trainerRatings?.[target.id]?.rating || 1}
                          onChange={v => updateTrainerRating(target.id, { rating: v })}
                          placeholder="Rating..."
                          minimal
                          openOnFocus={false}
                        />
                        <div className="relative">
                          <MessageSquare size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                          <input
                            type="text"
                            className="input-field h-[42px] pl-9 font-bold"
                            value={form.trainerRatings?.[target.id]?.feedback || ''}
                            onChange={e => updateTrainerRating(target.id, { feedback: e.target.value })}
                            placeholder="Feedback for this trainer..."
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="input-field flex min-h-[42px] items-center font-black">{`${Number(form.trainerRatings?.[target.id]?.rating) || 1} / 5`}</div>
                        <div className="input-field flex min-h-[42px] items-center font-bold">{form.trainerRatings?.[target.id]?.feedback || '-'}</div>
                      </div>
                    )}
                  </div>
                )) : (
                  <div className="rounded-2xl border border-dashed border-slate-200 p-4 text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:border-white/10">
                    Lead facilitator aur guide add karne ke baad rating boxes show honge.
                  </div>
                )}
              </div>
            )}
          </div>
          <div>
            <label className="label uppercase tracking-widest">Program Scope & Objectives</label>
            <div className="relative">
              <FileText size={14} className="absolute left-3 top-4 text-gray-400" />
              <textarea className="input-field pl-9 h-32 font-bold" value={form.description} readOnly={isLockedRecord} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="Enter comprehensive program scope and learning objectives..." />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-6 border-t dark:border-gray-800">
            <button className="btn-secondary" onClick={() => setModal(false)}>{editing ? 'Close Protocol' : 'Cancel Protocol'}</button>
            {canEditTrainingRating && <button className="btn-primary px-10" onClick={openTrainingRatingPrompt}><Star size={14} /> Submit Rating</button>}
            {!editing && <button className="btn-primary px-12" onClick={save}>Archive Schedule</button>}
          </div>
        </div>
      </Modal>

      <Modal open={ratingPrompt.open} onClose={closeRatingPrompt} title="Confirm Trainer Rating" size="md">
        <div className="space-y-5 py-5">
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-500/20 dark:bg-amber-500/10">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-200">
                <Star size={18} className="fill-current" />
              </div>
              <div>
                <p className="text-sm font-black text-amber-800 dark:text-amber-100">
                  Aap is employee ke trainers ko {ratingPrompt.average || 1} / 5 average rating submit kar rahe hain.
                </p>
                <p className="mt-1 text-xs font-bold text-amber-600 dark:text-amber-200">
                  Done ke baad rating Training Registry me show nahi hogi. Ye sirf Appraisal Registry me use hogi.
                </p>
              </div>
            </div>
          </div>
          <div className="space-y-2">
            {ratingPrompt.rows.map(row => (
              <div key={row.id} className="rounded-2xl border border-slate-200 bg-white p-3 dark:border-white/10 dark:bg-white/5">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-[11px] font-black uppercase tracking-widest text-slate-900 dark:text-white">{row.label}</p>
                    <p className="mt-1 text-[10px] font-bold uppercase tracking-widest text-slate-400">{row.role}</p>
                  </div>
                  <div className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-[11px] font-black text-amber-700 dark:bg-amber-500/15 dark:text-amber-200">
                    <Star size={12} className="fill-current" /> {row.rating} / 5
                  </div>
                </div>
                {row.feedback && <p className="mt-2 text-xs font-bold text-slate-500 dark:text-slate-300">{row.feedback}</p>}
              </div>
            ))}
          </div>
          <div className="flex justify-end gap-3 border-t border-slate-200/80 pt-4 dark:border-white/10">
            <button className="btn-secondary" onClick={closeRatingPrompt}>Edit Rating</button>
            <button className="btn-primary px-8" onClick={confirmTrainingRating}>
              <CheckCircle size={14} /> Done
            </button>
          </div>
        </div>
      </Modal>

      <Modal open={deletePrompt.open} onClose={closeDeletePrompt} title="Why Delete Training?" size="md">
        <div className="space-y-5 py-5">
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 dark:border-rose-500/20 dark:bg-rose-500/10">
            <p className="text-sm font-black text-rose-700 dark:text-rose-200">Delete reason mandatory hai.</p>
            <p className="mt-1 text-xs font-bold text-rose-500 dark:text-rose-300">
              {deletePrompt.label} delete karne ka reason audit register me save hoga.
            </p>
          </div>
          <div>
            <label className="label uppercase tracking-widest">Why delete training? *</label>
            <textarea
              className="input-field min-h-[120px] resize-none font-bold"
              value={deletePrompt.reason}
              onChange={event => setDeletePrompt(current => ({ ...current, reason: event.target.value }))}
              placeholder="Reason type karein..."
              autoFocus
            />
          </div>
          <div className="flex justify-end gap-3 border-t border-slate-200/80 pt-4 dark:border-white/10">
            <button className="btn-secondary" onClick={closeDeletePrompt}>Cancel</button>
            <button className="btn-primary bg-rose-600 hover:bg-rose-500" onClick={confirmTrainingDelete}>
              <Trash2 size={14} /> Delete Training
            </button>
          </div>
        </div>
      </Modal>

      <Modal open={printPreview} onClose={() => setPrintPreview(false)} title="Training Registry Print Preview" size="2xl">
        <div className="space-y-5 py-4">
          <div className="max-h-[70vh] overflow-auto rounded-xl border border-slate-200 bg-slate-100 p-4 dark:border-slate-700 dark:bg-slate-900">
            <HRRegisterPrintTemplate
              title="Training Registry Register"
              subtitle="Strategic development programs, facilitators, learning guides, and status summary"
              documentCode="HR-TRAINING-REGISTER"
              records={filtered}
              columns={trainingPrintColumns}
              summary={trainingPrintSummary}
            />
          </div>
          <div className="flex justify-end gap-3 border-t border-slate-200/80 pt-4 dark:border-white/10">
            <button className="btn-secondary" onClick={() => setPrintPreview(false)}>Close Preview</button>
            <button className="btn-primary px-10" onClick={() => window.print()}><Printer size={14} /> Print</button>
          </div>
        </div>
      </Modal>
      <Modal open={!!printRecord} onClose={() => setPrintRecord(null)} title="Training Record Print Preview" size="2xl">
        {printRecord && (
          <div className="space-y-5 py-4">
            <div className="max-h-[70vh] overflow-auto rounded-xl border border-slate-200 bg-slate-100 p-4 dark:border-slate-700 dark:bg-slate-900">
              <HRRegisterPrintTemplate
                title="Training Registry Register"
                subtitle="Single training program preview"
                documentCode="HR-TRAINING-REGISTER"
                records={[printRecord]}
                columns={trainingPrintColumns}
                summary={[
                  { label: 'Employee', value: getEmployee(printRecord)?.name || '-' },
                  { label: 'Program', value: printRecord.title || '-' },
                  { label: 'Status', value: printRecord.status || '-' },
                ]}
              />
            </div>
            <div className="flex justify-end gap-3 border-t border-slate-200/80 pt-4 dark:border-white/10">
              <button className="btn-secondary" onClick={() => setPrintRecord(null)}>Close Preview</button>
              <button className="btn-primary px-10" onClick={() => window.print()}><Printer size={14} /> Print</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
