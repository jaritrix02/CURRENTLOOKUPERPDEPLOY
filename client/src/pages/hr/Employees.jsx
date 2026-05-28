import { useEffect, useMemo, useState, useRef } from 'react'
import { Trash2, Edit3, RotateCcw, Printer, Image as ImageIcon, Plus, User, ShieldCheck, Briefcase, Wallet, Fingerprint, FileText, Upload, X, Eye, ArrowLeft, ArrowRight } from 'lucide-react'
import { useReactToPrint } from 'react-to-print'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { Modal, Badge, PageHeader, Spinner, Empty, FormRow, CalendarPicker, SearchableSelect, ExcelFilter, ExportButton, ImportButton, RecordPagination, SortableHeader, useRecordPagination, useTableSort } from '../../components/ui'
import EmployeeDossierTemplate from '../../components/ui/EmployeeDossierTemplate'
import { usePermissions } from '../../hooks/usePermissions'
import { exportToCSV, parseCSV } from '../../utils/exportUtils'

const blank = { employeeCode:'', name:'', fatherName:'', department:'', designation:'', employeeCategory:'', employeeType:'Full-Time', salary:'', phone:'', email:'', uanNumber:'', esiNumber:'', memberId:'', biometricId:'', dateOfBirth:'', joiningDate: new Date().toISOString().slice(0, 10), resignationDate:'', aadharNumber:'', panNumber:'', alternativeNumber:'', accountNo:'', bankName:'', ifscCode:'', paymode:'Bank Transfer', isActive: true, profileImage: null }

const MAX_DOCUMENT_SIZE = 5 * 1024 * 1024

const formatBytes = (bytes = 0) => {
  if (!bytes) return '0 KB'
  if (bytes < 1024 * 1024) return `${Math.ceil(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

const formatAadharInput = (value = '') => {
  const digits = String(value || '').replace(/\D/g, '').slice(0, 12)
  return digits.match(/.{1,4}/g)?.join('-') || ''
}

const formatPanInput = (value = '') => {
  const clean = String(value || '').replace(/[^a-z0-9]/gi, '').toUpperCase().slice(0, 10)
  const parts = [clean.slice(0, 5), clean.slice(5, 9), clean.slice(9, 10)].filter(Boolean)
  return parts.join('-')
}

const createDocumentRow = () => ({
  id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
  label: '',
  file: null,
  previewUrl: ''
})

const inferDocumentCategory = (label = '') => {
  const text = label.toLowerCase()
  if (text.includes('aadhar') || text.includes('aadhaar') || text.includes('pan') || text.includes('id')) return 'ID_PROOF'
  if (text.includes('10') || text.includes('12') || text.includes('marksheet') || text.includes('school') || text.includes('degree')) return 'EDUCATION'
  if (text.includes('experience') || text.includes('relieving')) return 'EXPERIENCE'
  if (text.includes('medical')) return 'MEDICAL'
  if (text.includes('bank')) return 'BANK'
  return 'OTHERS'
}

const getEmployeeTypeLabel = (employee = {}) => String(employee.employeeType || 'Full-Time').trim() || 'Full-Time'

export default function Employees() {
  const { canWrite, canDeleteSingle, canDeleteMulti } = usePermissions('hr_employees')
  const [list, setList]   = useState([])
  const [departments, setDepartments] = useState([])
  const [designations, setDesignations] = useState([])
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(false)
  const [form, setForm]   = useState(blank)
  const [editing, setEditing] = useState(null)
  const imgInputRef = useRef(null)
  const printRef = useRef(null)
  const [documentRows, setDocumentRows] = useState([createDocumentRow()])
  const [existingDocuments, setExistingDocuments] = useState([])
  const [documentsLoading, setDocumentsLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [importing, setImporting] = useState(false)
  const [documentSavingId, setDocumentSavingId] = useState(null)
  const [formStep, setFormStep] = useState(0)
  const [printModal, setPrintModal] = useState(false)
  const [printEmployee, setPrintEmployee] = useState(null)
  const [printDocuments, setPrintDocuments] = useState([])
  const [printLoading, setPrintLoading] = useState(false)
  const [selectedSearchEmployeeIds, setSelectedSearchEmployeeIds] = useState(null)
  const [filters, setFilters] = useState({ departments: null, employeeTypes: null, statuses: null })
  const [selectedIds, setSelectedIds] = useState([])
  const [toggleModal, setToggleModal] = useState({ open: false, employee: null, targetStatus: true, reason: '' })

  const handleToggleStatus = async () => {
    const { employee, targetStatus, reason } = toggleModal
    if (targetStatus && !reason.trim()) return toast.error('Activation reason is mandatory')
    
    const tid = toast.loading(targetStatus ? 'Activating personnel...' : 'Deactivating personnel...')
    try {
      await api.patch(`/employees/${employee.id}/toggle-status`, { isActive: targetStatus, activationReason: reason })
      toast.success(targetStatus ? 'Personnel activated successfully' : 'Personnel deactivated', { id: tid })
      setToggleModal({ open: false, employee: null, targetStatus: true, reason: '' })
      load()
    } catch (e) {
      toast.error(e.response?.data?.message || 'Status transition failed', { id: tid })
    }
  }
  const [showDepartmentQuickAdd, setShowDepartmentQuickAdd] = useState(false)
  const [newDepartment, setNewDepartment] = useState({ name: '', location: '' })
  const [addingDepartment, setAddingDepartment] = useState(false)
  const [showDesignationQuickAdd, setShowDesignationQuickAdd] = useState(false)
  const [newDesignation, setNewDesignation] = useState({ name: '' })
  const [addingDesignation, setAddingDesignation] = useState(false)
  const [showCategoryQuickAdd, setShowCategoryQuickAdd] = useState(false)
  const [newCategory, setNewCategory] = useState({ name: '' })
  const [addingCategory, setAddingCategory] = useState(false)
  const departmentSelectRef = useRef(null)
  const designationSelectRef = useRef(null)
  const categorySelectRef = useRef(null)
  const nextButtonRef = useRef(null)
  const quickAddDialogRef = useRef(null)
  const quickAddOpen = modal && (showDepartmentQuickAdd || showDesignationQuickAdd || showCategoryQuickAdd)

  const getFocusableControls = (root) => {
    if (!root) return []
    const selector = [
      'a[href]',
      'button:not([disabled])',
      'input:not([disabled])',
      'select:not([disabled])',
      'textarea:not([disabled])',
      '[tabindex]:not([tabindex="-1"])'
    ].join(',')
    return Array.from(root.querySelectorAll(selector)).filter((el) => {
      const style = window.getComputedStyle(el)
      return style.display !== 'none' && style.visibility !== 'hidden' && el.offsetParent !== null
    })
  }

  useEffect(() => {
    if (!quickAddOpen) return
    const timer = window.setTimeout(() => {
      const focusable = getFocusableControls(quickAddDialogRef.current)
      const preferred = focusable.find((el) => ['INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName))
      ;(preferred || focusable[0])?.focus()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [quickAddOpen, showDepartmentQuickAdd, showDesignationQuickAdd, showCategoryQuickAdd])

  const handleQuickAddTrapKeyDown = (event, onClose) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      onClose?.()
      return
    }

    if (event.key !== 'Tab') return

    const focusable = getFocusableControls(quickAddDialogRef.current)
    if (!focusable.length) {
      event.preventDefault()
      return
    }

    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    const active = document.activeElement

    if (!quickAddDialogRef.current?.contains(active)) {
      event.preventDefault()
      first.focus()
    } else if (event.shiftKey && active === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && active === last) {
      event.preventDefault()
      first.focus()
    }
  }

  const handleQuickAddFormKeyDown = (event, onSave) => {
    if (event.key !== 'Enter') return
    if (event.target?.closest?.('button')) return
    event.preventDefault()
    onSave?.()
  }

  const handlePrint = useReactToPrint({
    content: () => printRef.current,
    documentTitle: `Employee_Dossier_${printEmployee?.employeeCode || 'Preview'}`
  })

  const load = async () => {
    try {
      const [empRes, depRes, desRes, catRes] = await Promise.all([
        api.get('/employees?list=true'),
        api.get('/departments'),
        api.get('/designations'),
        api.get('/employee-categories')
      ])
      setList(empRes.data?.data || [])
      setDepartments(depRes.data?.data || [])
      setDesignations(desRes.data?.data || [])
      setCategories(catRes.data?.data || [])
    } catch (e) {
      toast.error(e.response?.data?.message || e.message || 'Data synchronization failed')
    } finally { setLoading(false) }
  }

  useEffect(() => { load() }, [])

  const set = (k, v) => setForm(p => ({...p, [k]:v}))

  const currentEmployeeCode = String(form.employeeCode || '').trim().toUpperCase()
  const duplicateEmployee = currentEmployeeCode
    ? list.find(emp => String(emp.employeeCode || '').trim().toUpperCase() === currentEmployeeCode && emp.id !== editing)
    : null
  const normalizeEmployeeIdentifier = (value) => String(value || '').replace(/[-\s]/g, '').toUpperCase()
  const currentAadharNumber = String(form.aadharNumber || '').replace(/\D/g, '')
  const currentPanNumber = String(form.panNumber || '').replace(/[^a-z0-9]/gi, '').toUpperCase()
  const currentUanNumber = normalizeEmployeeIdentifier(form.uanNumber)
  const currentEsiNumber = normalizeEmployeeIdentifier(form.esiNumber)
  const currentMemberId = normalizeEmployeeIdentifier(form.memberId)
  const currentBiometricId = normalizeEmployeeIdentifier(form.biometricId)
  const currentPanValid = /^[A-Z]{5}\d{4}[A-Z]$/.test(currentPanNumber)
  const duplicateAadharEmployee = currentAadharNumber.length === 12
    ? list.find(emp => String(emp.aadharNumber || '').replace(/\D/g, '') === currentAadharNumber && emp.id !== editing)
    : null
  const duplicatePanEmployee = currentPanValid
    ? list.find(emp => String(emp.panNumber || '').replace(/[^a-z0-9]/gi, '').toUpperCase() === currentPanNumber && emp.id !== editing)
    : null
  const duplicateUanEmployee = currentUanNumber
    ? list.find(emp => normalizeEmployeeIdentifier(emp.uanNumber) === currentUanNumber && emp.id !== editing)
    : null
  const duplicateEsiEmployee = currentEsiNumber
    ? list.find(emp => normalizeEmployeeIdentifier(emp.esiNumber) === currentEsiNumber && emp.id !== editing)
    : null
  const duplicateMemberEmployee = currentMemberId
    ? list.find(emp => normalizeEmployeeIdentifier(emp.memberId) === currentMemberId && emp.id !== editing)
    : null
  const duplicateBiometricEmployee = currentBiometricId
    ? list.find(emp => normalizeEmployeeIdentifier(emp.biometricId) === currentBiometricId && emp.id !== editing)
    : null
  const hasDuplicateIdentity = !!(duplicateEmployee || duplicateAadharEmployee || duplicatePanEmployee || duplicateUanEmployee || duplicateEsiEmployee || duplicateMemberEmployee || duplicateBiometricEmployee)
  const canReactivateEmployee = (emp) => !emp?.isActive && !!emp?.resignationDate

  const resetDocumentState = () => {
    documentRows.forEach(row => {
      if (row.previewUrl) URL.revokeObjectURL(row.previewUrl)
    })
    setDocumentRows([createDocumentRow()])
    setExistingDocuments([])
    setDocumentsLoading(false)
  }

  const resetDepartmentQuickAdd = () => {
    setShowDepartmentQuickAdd(false)
    setNewDepartment({ name: '', location: '' })
    setShowDesignationQuickAdd(false)
    setNewDesignation({ name: '' })
    setShowCategoryQuickAdd(false)
    setNewCategory({ name: '' })
  }

  const closeQuickAddAndFocus = (targetRef) => {
    resetDepartmentQuickAdd()
    window.setTimeout(() => targetRef?.current?.focus(), 0)
  }

  const loadEmployeeDocuments = async (employeeId) => {
    setDocumentsLoading(true)
    try {
      const res = await api.get(`/employees/${employeeId}/documents`)
      setExistingDocuments(res.data?.data || [])
    } catch (e) {
      toast.error('Personnel documents could not be loaded')
    } finally {
      setDocumentsLoading(false)
    }
  }

  const openCreateModal = () => {
    setForm({ ...blank, isActive: true })
    setEditing(null)
    resetDocumentState()
    resetDepartmentQuickAdd()
    setFormStep(0)
    setModal(true)
  }

  const openEditModal = (emp) => {
    setForm({ ...blank, ...emp, salary: String(emp.salary || 0), dateOfBirth: emp.dateOfBirth?.slice(0,10) || '', joiningDate: emp.joiningDate?.slice(0,10) || '' })
    setEditing(emp.id)
    resetDocumentState()
    resetDepartmentQuickAdd()
    setExistingDocuments([])
    setFormStep(0)
    setModal(true)
    loadEmployeeDocuments(emp.id)
    api.get(`/employees/${emp.id}`)
      .then(res => {
        const fresh = res.data?.data
        if (fresh) setForm({ ...blank, ...fresh, salary: String(fresh.salary || 0), dateOfBirth: fresh.dateOfBirth?.slice(0,10) || '', joiningDate: fresh.joiningDate?.slice(0,10) || '' })
      })
      .catch(e => toast.error(e.response?.data?.message || 'Employee detail could not be loaded'))
  }

  const updateDocumentLabel = (rowId, label) => {
    setDocumentRows(rows => rows.map(row => row.id === rowId ? { ...row, label } : row))
  }

  const addDocumentRow = () => {
    setDocumentRows(rows => [...rows, createDocumentRow()])
  }

  const removeDocumentRow = (rowId) => {
    const row = documentRows.find(item => item.id === rowId)
    if (row?.previewUrl) URL.revokeObjectURL(row.previewUrl)
    setDocumentRows(rows => rows.length === 1 ? [{ ...rows[0], label: '', file: null, previewUrl: '' }] : rows.filter(item => item.id !== rowId))
  }

  const handleDocumentSelect = (rowId, file) => {
    if (!file) return
    if (file.size > MAX_DOCUMENT_SIZE) {
      toast.error('Document file size must be less than 5MB')
      return
    }
    const oldRow = documentRows.find(row => row.id === rowId)
    if (oldRow?.previewUrl) URL.revokeObjectURL(oldRow.previewUrl)
    const previewUrl = URL.createObjectURL(file)
    setDocumentRows(rows => rows.map(row => row.id === rowId ? { ...row, file, previewUrl } : row))
  }

  const removeDocumentFile = (rowId) => {
    const row = documentRows.find(item => item.id === rowId)
    if (row?.previewUrl) URL.revokeObjectURL(row.previewUrl)
    setDocumentRows(rows => rows.map(item => item.id === rowId ? { ...item, file: null, previewUrl: '' } : item))
  }

  const uploadPendingDocuments = async (employeeId) => {
    const pendingDocuments = documentRows.filter(row => row.file)
    for (const doc of pendingDocuments) {
      const data = new FormData()
      data.append('employeeId', employeeId)
      data.append('documentCategory', inferDocumentCategory(doc.label))
      data.append('customCategory', doc.label.trim() || doc.file.name)
      data.append('file', doc.file)
      await api.post('/employees/documents', data, { headers: { 'Content-Type': 'multipart/form-data' } })
    }
    return pendingDocuments.length
  }

  const deleteExistingDocument = async (documentId) => {
    if (!confirm('Delete this uploaded personnel document?')) return
    try {
      await api.delete(`/employees/documents/${documentId}`)
      setExistingDocuments(docs => docs.filter(doc => doc.id !== documentId))
      toast.success('Document removed')
    } catch (e) {
      toast.error(e.response?.data?.message || 'Document could not be removed')
    }
  }

  const openPrintPreview = async (emp) => {
    setPrintEmployee(emp)
    setPrintDocuments([])
    setPrintModal(true)
    setPrintLoading(true)
    try {
      const [employeeRes, documentRes] = await Promise.all([
        api.get(`/employees/${emp.id}`),
        api.get(`/employees/${emp.id}/documents`)
      ])
      setPrintEmployee(employeeRes.data?.data || emp)
      setPrintDocuments(documentRes.data?.data || [])
    } catch (e) {
      toast.error('Print documents could not be loaded')
    } finally {
      setPrintLoading(false)
    }
  }

  const getCleanEmployeePayload = () => ({
    ...form,
    aadharNumber: String(form.aadharNumber || '').replace(/[-\s]/g, ''),
    panNumber: String(form.panNumber || '').replace(/[-\s]/g, '').toUpperCase(),
    email: String(form.email || '').trim().toLowerCase(),
    phone: String(form.phone || '').replace(/[-\s]/g, ''),
    uanNumber: String(form.uanNumber || '').trim().toUpperCase(),
    memberId: String(form.memberId || '').trim().toUpperCase(),
    biometricId: String(form.biometricId || '').trim().toUpperCase(),
    esiNumber: String(form.esiNumber || '').trim().toUpperCase(),
    salary: parseFloat(form.salary || 0),
    isActive: !!form.isActive
  })

  const validateEmployeePayload = (payload, validatePendingDocuments = false) => {
    if (!payload.employeeCode || !payload.name) return 'Employee Code and Full Name are required'
    if (duplicateEmployee) return `Employee Code already exists for ${duplicateEmployee.name}`
    if (duplicateAadharEmployee) return `Aadhar Number already exists for ${duplicateAadharEmployee.name}`
    if (duplicatePanEmployee) return `PAN Number already exists for ${duplicatePanEmployee.name}`
    if (duplicateUanEmployee) return `PF / UAN Number already exists for ${duplicateUanEmployee.name}`
    if (duplicateEsiEmployee) return `ESI Number already exists for ${duplicateEsiEmployee.name}`
    if (duplicateMemberEmployee) return `Member ID already exists for ${duplicateMemberEmployee.name}`
    if (duplicateBiometricEmployee) return `Biometric ID already exists for ${duplicateBiometricEmployee.name}`
    if (payload.aadharNumber && !/^\d{12}$/.test(payload.aadharNumber)) return 'Aadhar Number must be exactly 12 digits'
    if (payload.panNumber && !/^[A-Z]{5}\d{4}[A-Z]$/.test(payload.panNumber)) return 'PAN Number must follow AAAAA-1111-B format'
    if (payload.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email)) return 'Email format is invalid'
    if (validatePendingDocuments && documentRows.some(row => row.file && !row.label.trim())) return 'Document name is required for every upload'
    return ''
  }

  const goNextStep = () => {
    if (duplicateEmployee) {
      toast.error(`Employee Code already exists for ${duplicateEmployee.name}`)
      return
    }
    if (duplicateAadharEmployee) {
      toast.error(`Aadhar Number already exists for ${duplicateAadharEmployee.name}`)
      return
    }
    if (duplicatePanEmployee) {
      toast.error(`PAN Number already exists for ${duplicatePanEmployee.name}`)
      return
    }
    setFormStep(s => Math.min(3, s + 1))
  }

  const ensureEmployeeSaved = async () => {
    const payload = getCleanEmployeePayload()
    const error = validateEmployeePayload(payload)
    if (error) throw new Error(error)

    if (editing) {
      await api.put(`/employees/${editing}`, payload)
      return editing
    }

    const res = await api.post('/employees', payload)
    const employeeId = res.data?.data?.id
    if (!employeeId) throw new Error('Employee could not be saved before document upload')
    setEditing(employeeId)
    return employeeId
  }

  const clearDocumentRowAfterSave = (rowId) => {
    const row = documentRows.find(item => item.id === rowId)
    if (row?.previewUrl) URL.revokeObjectURL(row.previewUrl)
    setDocumentRows(rows => rows.length === 1 ? [createDocumentRow()] : rows.filter(item => item.id !== rowId))
  }

  const saveDocumentRow = async (row) => {
    if (documentSavingId) return
    if (!row.label.trim()) return toast.error('Document name is required')
    if (!row.file) return toast.error('Please choose a file before saving')

    const tid = toast.loading('Saving document...')
    setDocumentSavingId(row.id)
    try {
      const employeeId = await ensureEmployeeSaved()
      const data = new FormData()
      data.append('employeeId', employeeId)
      data.append('documentCategory', inferDocumentCategory(row.label))
      data.append('customCategory', row.label.trim())
      data.append('file', row.file)
      const res = await api.post('/employees/documents', data, { headers: { 'Content-Type': 'multipart/form-data' } })
      if (res.data?.data) setExistingDocuments(docs => [res.data.data, ...docs])
      clearDocumentRowAfterSave(row.id)
      load()
      toast.success('Document saved', { id: tid })
    } catch (e) {
      toast.error(e.response?.data?.message || e.message || 'Document could not be saved', { id: tid })
    } finally {
      setDocumentSavingId(null)
    }
  }
  
  const save = async () => {
    if (saving) return
    const payload = getCleanEmployeePayload()
    const error = validateEmployeePayload(payload, true)
    if (error) return toast.error(error)

    const tid = toast.loading('Syncing personnel record...')
    setSaving(true)
    try {
      const res = editing ? await api.put(`/employees/${editing}`, payload) : await api.post('/employees', payload)
      const employeeId = editing || res.data?.data?.id
      const uploadedCount = employeeId ? await uploadPendingDocuments(employeeId) : 0
      toast.success(uploadedCount ? `Personnel record synchronized with ${uploadedCount} document(s)` : 'Personnel record synchronized', { id: tid })
      setModal(false)
      resetDocumentState()
      resetDepartmentQuickAdd()
      load()
    } catch (e) {
      toast.error(e.response?.data?.message || 'Synchronization failed', { id: tid })
    } finally {
      setSaving(false)
    }
  }

  const employeeSearchOptions = useMemo(() => {
    let base = list
    if (filters.departments && filters.departments.length > 0) {
      base = base.filter(e => filters.departments.includes(e.department))
    }
    if (filters.employeeTypes && filters.employeeTypes.length > 0) {
      base = base.filter(e => filters.employeeTypes.includes(getEmployeeTypeLabel(e)))
    }
    if (filters.statuses && filters.statuses.length > 0) {
      const activeStates = filters.statuses.map(s => s === 'ACTIVE')
      base = base.filter(e => activeStates.includes(e.isActive))
    }
    return base.map(emp => ({
      id: emp.id,
      label: `${emp.employeeCode || 'No Code'} - ${emp.name || 'Unnamed Employee'}`,
      sortLabel: emp.name || emp.employeeCode || '',
      subLabel: [emp.department, emp.designation].filter(Boolean).join(' - ') || 'No department assigned'
    }))
  }, [list, filters.departments, filters.employeeTypes, filters.statuses])

  const filteredDepartments = useMemo(() => {
    let base = list
    if (selectedSearchEmployeeIds && selectedSearchEmployeeIds.length > 0) {
      base = base.filter(e => selectedSearchEmployeeIds.includes(e.id))
    }
    if (filters.statuses && filters.statuses.length > 0) {
      const activeStates = filters.statuses.map(s => s === 'ACTIVE')
      base = base.filter(e => activeStates.includes(e.isActive))
    }
    if (filters.employeeTypes && filters.employeeTypes.length > 0) {
      base = base.filter(e => filters.employeeTypes.includes(getEmployeeTypeLabel(e)))
    }
    const visibleDepts = new Set(base.map(e => e.department))
    return departments.filter(d => visibleDepts.has(d.name))
  }, [departments, list, selectedSearchEmployeeIds, filters.statuses, filters.employeeTypes])

  const filteredEmployeeTypes = useMemo(() => {
    let base = list
    if (selectedSearchEmployeeIds && selectedSearchEmployeeIds.length > 0) {
      base = base.filter(e => selectedSearchEmployeeIds.includes(e.id))
    }
    if (filters.departments && filters.departments.length > 0) {
      base = base.filter(e => filters.departments.includes(e.department))
    }
    if (filters.statuses && filters.statuses.length > 0) {
      const activeStates = filters.statuses.map(s => s === 'ACTIVE')
      base = base.filter(e => activeStates.includes(e.isActive))
    }
    const seen = new Set()
    return base
      .map(emp => getEmployeeTypeLabel(emp))
      .filter(type => {
        if (!type || seen.has(type)) return false
        seen.add(type)
        return true
      })
      .sort((a, b) => a.localeCompare(b))
      .map(type => ({ label: type, value: type }))
  }, [list, selectedSearchEmployeeIds, filters.departments, filters.statuses])

  const filteredStatuses = useMemo(() => {
    let base = list
    if (selectedSearchEmployeeIds && selectedSearchEmployeeIds.length > 0) {
      base = base.filter(e => selectedSearchEmployeeIds.includes(e.id))
    }
    if (filters.departments && filters.departments.length > 0) {
      base = base.filter(e => filters.departments.includes(e.department))
    }
    if (filters.employeeTypes && filters.employeeTypes.length > 0) {
      base = base.filter(e => filters.employeeTypes.includes(getEmployeeTypeLabel(e)))
    }
    const statuses = new Set(base.map(e => e.isActive ? 'ACTIVE' : 'INACTIVE'))
    return [
      { label: 'Active', value: 'ACTIVE' },
      { label: 'Inactive', value: 'INACTIVE' }
    ].filter(s => statuses.has(s.value))
  }, [list, selectedSearchEmployeeIds, filters.departments, filters.employeeTypes])

  const normalizeEmployeeImportRow = (row) => {
    const keyMap = {
      empcode: 'employeeCode',
      employeecode: 'employeeCode',
      employeenumber: 'employeeCode',
      employeeid: 'employeeCode',
      staffcode: 'employeeCode',
      code: 'employeeCode',
      name: 'name',
      fullname: 'name',
      employeename: 'name',
      personnelname: 'name',
      fathername: 'fatherName',
      fathersname: 'fatherName',
      department: 'department',
      departmentname: 'department',
      functionaldepartment: 'department',
      functionalname: 'department',
      departmentlocation: 'departmentLocation',
      location: 'departmentLocation',
      sitelocation: 'departmentLocation',
      designation: 'designation',
      designationname: 'designation',
      personneldesignation: 'designation',
      jobtitle: 'designation',
      category: 'employeeCategory',
      employeecategory: 'employeeCategory',
      classification: 'employeeCategory',
      employeeclassification: 'employeeCategory',
      personnelclassification: 'employeeCategory',
      designationcategory: 'employeeCategory',
      type: 'employeeType',
      employeetype: 'employeeType',
      salary: 'salary',
      basicsalary: 'salary',
      grosssalary: 'salary',
      phone: 'phone',
      mobile: 'phone',
      mobilenumber: 'phone',
      contactnumber: 'phone',
      alternativenumber: 'alternativeNumber',
      alternatephone: 'alternativeNumber',
      alternatemobile: 'alternativeNumber',
      officialemail: 'email',
      email: 'email',
      emailofficial: 'email',
      pfnumber: 'uanNumber',
      pfno: 'uanNumber',
      pfuan: 'uanNumber',
      pfuannumber: 'uanNumber',
      uan: 'uanNumber',
      uanno: 'uanNumber',
      uannumber: 'uanNumber',
      esi: 'esiNumber',
      esino: 'esiNumber',
      esinumber: 'esiNumber',
      esic: 'esiNumber',
      esicno: 'esiNumber',
      esicnumber: 'esiNumber',
      memberid: 'memberId',
      memberno: 'memberId',
      membernumber: 'memberId',
      pfmemberid: 'memberId',
      biometricid: 'biometricId',
      biometricuserid: 'biometricId',
      machineid: 'biometricId',
      deviceuserid: 'biometricId',
      dob: 'dateOfBirth',
      dateofbirth: 'dateOfBirth',
      birthdate: 'dateOfBirth',
      aadhar: 'aadharNumber',
      aadhaar: 'aadharNumber',
      aadharno: 'aadharNumber',
      aadhaarno: 'aadharNumber',
      aadharnumber: 'aadharNumber',
      aadhaarnumber: 'aadharNumber',
      pan: 'panNumber',
      panno: 'panNumber',
      pancard: 'panNumber',
      pancardnumber: 'panNumber',
      pannumber: 'panNumber',
      taxid: 'panNumber',
      bankname: 'bankName',
      accountno: 'accountNo',
      bankaccountno: 'accountNo',
      accountnumber: 'accountNo',
      bankaccountnumber: 'accountNo',
      ifsccode: 'ifscCode',
      ifscode: 'ifscCode',
      ifccode: 'ifscCode',
      paymentmode: 'paymode',
      salarypaymentmode: 'paymode',
      paymode: 'paymode',
      joiningdate: 'joiningDate',
      dateofjoining: 'joiningDate',
      joindate: 'joiningDate',
      resignationdate: 'resignationDate',
      dateofresignation: 'resignationDate',
      status: 'isActive',
      employeestatus: 'isActive',
      isactive: 'isActive'
    }

    const resolveMappedKey = (lookupKey) => {
      if (keyMap[lookupKey]) return keyMap[lookupKey]
      if (lookupKey.includes('employeecode') || lookupKey.includes('empcode')) return 'employeeCode'
      if (lookupKey.includes('fullname') || lookupKey.includes('employeename')) return 'name'
      if (lookupKey.includes('father')) return 'fatherName'
      if (lookupKey.includes('departmentlocation') || lookupKey.includes('sitelocation')) return 'departmentLocation'
      if (lookupKey.includes('department')) return 'department'
      if (lookupKey.includes('designation')) return 'designation'
      if (lookupKey.includes('classification') || lookupKey.includes('category')) return 'employeeCategory'
      if (lookupKey.includes('employeetype')) return 'employeeType'
      if (lookupKey.includes('salary')) return 'salary'
      if (lookupKey.includes('alternative') || lookupKey.includes('alternate')) return 'alternativeNumber'
      if (lookupKey.includes('mobile') || lookupKey.includes('phone') || lookupKey.includes('contact')) return 'phone'
      if (lookupKey.includes('email')) return 'email'
      if (lookupKey.includes('pf') || lookupKey.includes('uan')) return 'uanNumber'
      if (lookupKey.includes('esi')) return 'esiNumber'
      if (lookupKey.includes('member')) return 'memberId'
      if (lookupKey.includes('biometric') || lookupKey.includes('machineid') || lookupKey.includes('deviceuserid')) return 'biometricId'
      if (lookupKey.includes('dateofbirth') || lookupKey === 'dob' || lookupKey.includes('birthdate')) return 'dateOfBirth'
      if (lookupKey.includes('aadhaar') || lookupKey.includes('aadhar')) return 'aadharNumber'
      if (lookupKey.includes('pan') || lookupKey.includes('taxid')) return 'panNumber'
      if (lookupKey.includes('bankname')) return 'bankName'
      if (lookupKey.includes('account')) return 'accountNo'
      if (lookupKey.includes('ifsc') || lookupKey.includes('ifc')) return 'ifscCode'
      if (lookupKey.includes('payment') || lookupKey.includes('paymode')) return 'paymode'
      if (lookupKey.includes('resignation')) return 'resignationDate'
      if (lookupKey.includes('joining') || lookupKey.includes('dateofjoining') || lookupKey.includes('joindate')) return 'joiningDate'
      if (lookupKey.includes('status') || lookupKey.includes('active')) return 'isActive'
      return ''
    }

    const normalized = {}
    Object.entries(row).forEach(([key, value]) => {
      const lookupKey = String(key).toLowerCase().replace(/[^a-z0-9]/g, '')
      const mappedKey = resolveMappedKey(lookupKey)
      if (!mappedKey) return
      normalized[mappedKey] = String(value ?? '').trim()
    })

    const normalizeLongNumberText = (value) => {
      const text = String(value ?? '').trim().replace(/,/g, '')
      const decimalInteger = text.match(/^(\d+)\.0+$/)
      if (decimalInteger) return decimalInteger[1]
      if (!/e/i.test(text)) return text
      const number = Number(text)
      if (!Number.isFinite(number)) return text
      return number.toLocaleString('fullwide', { useGrouping: false, maximumFractionDigits: 0 })
    }
    const cleanDigits = (value) => normalizeLongNumberText(value).replace(/\D/g, '')
    const cleanMoney = (value) => {
      const matches = normalizeLongNumberText(value).match(/-?\d+(?:\.\d+)?/g)
      return Number(matches ? matches.join('') : '') || 0
    }
    const normalizeDateText = (value) => {
      const text = String(value ?? '').trim()
      const match = text.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/)
      if (!match) return text
      const [, day, month, year] = match
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    }
    if (normalized.salary !== undefined) normalized.salary = cleanMoney(normalized.salary)
    ;['phone', 'alternativeNumber', 'aadharNumber', 'accountNo'].forEach(key => {
      if (normalized[key] !== undefined) normalized[key] = cleanDigits(normalized[key])
    })
    if (normalized.panNumber !== undefined) normalized.panNumber = String(normalized.panNumber).replace(/[^a-z0-9]/gi, '').toUpperCase()
    ;['employeeCode', 'uanNumber', 'esiNumber', 'memberId', 'ifscCode'].forEach(key => {
      if (normalized[key] !== undefined) normalized[key] = String(normalized[key]).replace(/[-\s]/g, '').toUpperCase()
    })
    ;['dateOfBirth', 'joiningDate', 'resignationDate'].forEach(key => {
      if (normalized[key] !== undefined) normalized[key] = normalizeDateText(normalized[key])
    })
    if (normalized.isActive !== undefined) {
      const value = String(normalized.isActive).trim().toUpperCase()
      normalized.isActive = !['FALSE', 'INACTIVE', 'NO', '0'].includes(value)
    } else {
      normalized.isActive = true
    }

    return normalized
  }

  const handleImportEmployees = async (file) => {
    if (!file || importing) return
    if (!file.name.toLowerCase().endsWith('.csv')) {
      toast.error('Please upload CSV file for database import')
      return
    }

    setImporting(true)
    try {
      const rows = await parseCSV(file)
      const employees = rows
        .map((row, index) => ({ ...normalizeEmployeeImportRow(row), __rowNumber: index + 2 }))
        .filter(emp => emp.employeeCode || emp.name)
      if (!employees.length) throw new Error('No employee rows found in CSV')

      const missingRequired = employees.find(emp => !emp.employeeCode || !emp.name)
      if (missingRequired) throw new Error(`Row ${missingRequired.__rowNumber}: Employee Code and Full Name are required`)

      const findDuplicateInFile = (key, label, normalize = value => String(value || '').trim().toUpperCase()) => {
        const seen = new Map()
        for (const emp of employees) {
          const value = normalize(emp[key])
          if (!value) continue
          if (seen.has(value)) return `${label} ${value} duplicate in CSV rows ${seen.get(value)} and ${emp.__rowNumber}`
          seen.set(value, emp.__rowNumber)
        }
        return ''
      }

      const duplicateInFile =
        findDuplicateInFile('employeeCode', 'Employee Code') ||
        findDuplicateInFile('aadharNumber', 'Aadhar Number', value => String(value || '').replace(/\D/g, '')) ||
        findDuplicateInFile('panNumber', 'PAN Number', value => String(value || '').replace(/[^a-z0-9]/gi, '').toUpperCase()) ||
        findDuplicateInFile('uanNumber', 'PF / UAN Number') ||
        findDuplicateInFile('esiNumber', 'ESI Number') ||
        findDuplicateInFile('memberId', 'Member ID')
      if (duplicateInFile) throw new Error(duplicateInFile)

      const existingEmployeeCode = employees.find(emp =>
        list.some(existing => String(existing.employeeCode || '').trim().toUpperCase() === String(emp.employeeCode || '').trim().toUpperCase())
      )
      if (existingEmployeeCode) {
        const existing = list.find(item => String(item.employeeCode || '').trim().toUpperCase() === String(existingEmployeeCode.employeeCode || '').trim().toUpperCase())
        throw new Error(`Row ${existingEmployeeCode.__rowNumber}: Employee Code ${existingEmployeeCode.employeeCode} already exists for ${existing?.name || 'another employee'}`)
      }

      const existingAadhar = employees.find(emp =>
        emp.aadharNumber && list.some(existing => String(existing.aadharNumber || '').replace(/\D/g, '') === String(emp.aadharNumber || '').replace(/\D/g, ''))
      )
      if (existingAadhar) {
        const existing = list.find(item => String(item.aadharNumber || '').replace(/\D/g, '') === String(existingAadhar.aadharNumber || '').replace(/\D/g, ''))
        throw new Error(`Row ${existingAadhar.__rowNumber}: Aadhar Number already exists for ${existing?.name || 'another employee'}`)
      }

      const existingPan = employees.find(emp =>
        emp.panNumber && list.some(existing => String(existing.panNumber || '').replace(/[^a-z0-9]/gi, '').toUpperCase() === String(emp.panNumber || '').replace(/[^a-z0-9]/gi, '').toUpperCase())
      )
      if (existingPan) {
        const existing = list.find(item => String(item.panNumber || '').replace(/[^a-z0-9]/gi, '').toUpperCase() === String(existingPan.panNumber || '').replace(/[^a-z0-9]/gi, '').toUpperCase())
        throw new Error(`Row ${existingPan.__rowNumber}: PAN Number already exists for ${existing?.name || 'another employee'}`)
      }

      const findExistingImportDuplicate = (key, label, normalize = normalizeEmployeeIdentifier) => {
        const duplicate = employees.find(emp =>
          emp[key] && list.some(existing => normalize(existing[key]) === normalize(emp[key]))
        )
        if (!duplicate) return ''
        const existing = list.find(item => normalize(item[key]) === normalize(duplicate[key]))
        return `Row ${duplicate.__rowNumber}: ${label} already exists for ${existing?.name || 'another employee'}`
      }

      const existingOptionalIdentity =
        findExistingImportDuplicate('uanNumber', 'PF / UAN Number') ||
        findExistingImportDuplicate('esiNumber', 'ESI Number') ||
        findExistingImportDuplicate('memberId', 'Member ID')
      if (existingOptionalIdentity) throw new Error(existingOptionalIdentity)

      const tid = toast.loading('Importing employee records...')
      try {
        const res = await api.post('/employees/bulk', employees)
        const result = res.data?.data
        const message = result
          ? `Import complete: ${result.created || 0} added`
          : `Imported ${employees.length} employee record(s)`
        toast.success(message, { id: tid })
        load()
      } catch (e) {
        toast.error(e.response?.data?.message || 'Employee import failed', { id: tid })
      }
    } catch (e) {
      toast.error(e.message || 'CSV file could not be imported')
    } finally {
      setImporting(false)
    }
  }

  const filtered = list.filter(e => {
    const matchSearch = selectedSearchEmployeeIds === null || selectedSearchEmployeeIds.includes(e.id)
    const matchDept = filters.departments === null || filters.departments.includes(e.department)
    const matchType = filters.employeeTypes === null || filters.employeeTypes.includes(getEmployeeTypeLabel(e))
    const statusValue = e.isActive ? 'ACTIVE' : 'INACTIVE'
    const matchStatus = filters.statuses === null || filters.statuses.includes(statusValue)
    return matchSearch && matchDept && matchType && matchStatus
  })
  const { sortedRecords: sortedEmployees, sortConfig, requestSort } = useTableSort(filtered)
  const employeePagination = useRecordPagination(sortedEmployees, {
    resetKey: JSON.stringify({ selectedSearchEmployeeIds, filters, sortConfig })
  })
  const pagedEmployees = employeePagination.pageRecords

  const handleExport = () => {
    const headers = [
      { label: 'Employee Code', key: 'employeeCode' },
      { label: 'Full Name', key: 'name' },
      { label: 'Father Name', key: 'fatherName' },
      { label: 'Department', key: 'department' },
      { label: 'Designation', key: 'designation' },
      { label: 'Employee Category', key: 'employeeCategory' },
      { label: 'Employee Type', key: 'employeeType' },
      { label: 'Salary', key: 'salary' },
      { label: 'Mobile Number', key: 'phone' },
      { label: 'Alternative Number', key: 'alternativeNumber' },
      { label: 'Official Email', key: 'email' },
      { label: 'Date of Birth', key: 'dateOfBirth' },
      { label: 'PF / UAN Number', key: 'uanNumber' },
      { label: 'ESI Number', key: 'esiNumber' },
      { label: 'Member ID', key: 'memberId' },
      { label: 'Biometric ID', key: 'biometricId' },
      { label: 'Aadhar Number', key: 'aadharNumber' },
      { label: 'PAN Number', key: 'panNumber' },
      { label: 'Bank Name', key: 'bankName' },
      { label: 'Account Number', key: 'accountNo' },
      { label: 'IFSC Code', key: 'ifscCode' },
      { label: 'Payment Mode', key: 'paymode' },
      { label: 'Joining Date', key: 'joiningDate' },
      { label: 'Resignation Date', key: 'resignationDate' },
      { label: 'Employee Status', key: 'isActive' }
    ]
    exportToCSV(sortedEmployees, `Personnel_Registry_${new Date().toISOString().slice(0,10)}`, headers)
    toast.success('Registry data exported')
  }

  const handleDeleteEmployee = async (id) => {
    if (!confirm('Delete this employee record permanently?')) return
    const tid = toast.loading('Deleting employee...')
    try {
      const res = await api.delete(`/employees/${id}`)
      toast.success(res.data?.message || 'Employee deleted', { id: tid })
      setSelectedIds(p => p.filter(itemId => itemId !== id))
      load()
    } catch (e) {
      toast.error(e.response?.data?.message || 'Employee could not be deleted', { id: tid })
    }
  }

  const handleBulkDelete = async () => {
    if (!selectedIds.length) return toast.error('Please select employees to delete')
    if (!confirm(`Delete ${selectedIds.length} selected employee records permanently?`)) return
    const tid = toast.loading('Deleting selected employees...')
    try {
      const res = await api.post('/employees/delete-selected', { ids: selectedIds })
      toast.success(res.data?.message || 'Selected employees deleted', { id: tid })
      setSelectedIds([])
      load()
    } catch (e) {
      toast.error(e.response?.data?.message || 'Selected employees could not be deleted', { id: tid })
    }
  }

  const saveQuickDepartment = async () => {
    const name = newDepartment.name.trim().toUpperCase()
    const location = newDepartment.location.trim().toUpperCase()
    if (!name) return toast.error('Department name is required')

    setAddingDepartment(true)
    const tid = toast.loading('Saving department...')
    try {
      const res = await api.post('/departments', { name, location })
      const department = res.data?.data
      setDepartments(prev => [...prev.filter(dep => dep.name !== department.name), department].sort((a, b) => a.name.localeCompare(b.name)))
      set('department', department.name)
      closeQuickAddAndFocus(designationSelectRef)
      toast.success('Department added and selected', { id: tid })
    } catch (e) {
      toast.error(e.response?.data?.message || 'Department could not be added', { id: tid })
    } finally {
      setAddingDepartment(false)
    }
  }

  const saveQuickDesignation = async () => {
    const name = newDesignation.name.trim().toUpperCase()
    if (!name) return toast.error('Designation name is required')

    setAddingDesignation(true)
    const tid = toast.loading('Saving designation...')
    try {
      const res = await api.post('/designations', { name })
      const designation = res.data?.data
      setDesignations(prev => [...prev.filter(item => item.name !== designation.name), designation].sort((a, b) => a.name.localeCompare(b.name)))
      set('designation', designation.name)
      closeQuickAddAndFocus(categorySelectRef)
      toast.success('Designation added and selected', { id: tid })
    } catch (e) {
      toast.error(e.response?.data?.message || 'Designation could not be added', { id: tid })
    } finally {
      setAddingDesignation(false)
    }
  }

  const saveQuickCategory = async () => {
    const name = newCategory.name.trim().toUpperCase()
    if (!name) return toast.error('Category name is required')

    setAddingCategory(true)
    const tid = toast.loading('Saving category...')
    try {
      const res = await api.post('/employee-categories', { name })
      const category = res.data?.data
      setCategories(prev => [...prev.filter(item => item.name !== category.name), category].sort((a, b) => a.name.localeCompare(b.name)))
      set('employeeCategory', category.name)
      closeQuickAddAndFocus(nextButtonRef)
      toast.success('Category added and selected', { id: tid })
    } catch (e) {
      toast.error(e.response?.data?.message || 'Category could not be added', { id: tid })
    } finally {
      setAddingCategory(false)
    }
  }

  return (
    <div className="employee-master-page">
      <PageHeader 
        title="Employee Master" 
        subtitle="Manage the industrial workforce directory, departmental structures, and digital personnel files."
        icon={<ShieldCheck size={24} className="text-indigo-600" />}
        actions={<div className="flex gap-3">
          {canDeleteMulti && selectedIds.length > 0 && <button className="btn-secondary text-rose-600 border-rose-200 bg-rose-50 hover:bg-rose-600 hover:text-white" onClick={handleBulkDelete}><Trash2 size={14} /> Delete Selected ({selectedIds.length})</button>}
          {canWrite && <ImportButton onFileSelect={handleImportEmployees} accept=".csv" label="Import CSV" loading={importing} />}
          <ExportButton onClick={handleExport} />
          {canWrite && <button className="btn-primary" onClick={openCreateModal}><Plus size={16} /> Add Employee</button>}
        </div>} 
      />

      <div className="card p-4">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4 items-end">
          <div className="md:col-span-2">
            <ExcelFilter
              label="Employee Search"
              options={employeeSearchOptions}
              value={selectedSearchEmployeeIds}
              labelKey="label"
              valueKey="id"
              onChange={setSelectedSearchEmployeeIds}
              placeholder="All Employees"
            />
          </div>
          <ExcelFilter
            label="Department"
            options={filteredDepartments}
            value={filters.departments}
            labelKey="name" valueKey="name"
            onChange={values => setFilters(p => ({ ...p, departments: values }))}
            placeholder="All Departments"
          />
          <ExcelFilter
            label="Employee Type"
            options={filteredEmployeeTypes}
            value={filters.employeeTypes}
            onChange={values => setFilters(p => ({ ...p, employeeTypes: values }))}
            placeholder="All Employee Types"
          />
          <div className="flex gap-2">
            <div className="flex-1">
              <ExcelFilter
                label="Status"
                options={filteredStatuses}
                value={filters.statuses}
                onChange={values => setFilters(p => ({ ...p, statuses: values }))}
                placeholder="All Status"
              />
            </div>
            <button className="btn-secondary h-[42px] px-3 mt-auto" onClick={() => {setFilters({ departments: null, employeeTypes: null, statuses: null }); setSelectedSearchEmployeeIds(null)}} title="Reset Filters"><RotateCcw size={16}/></button>
          </div>
        </div>
      </div>

      {loading ? <Spinner /> : (
        <div className="record-table-card card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-gray-50 dark:bg-gray-800">
                <tr>
                  {canDeleteMulti && (
                    <th className="px-6 py-3 w-10">
                      <input
                        type="checkbox"
                        className="accent-indigo-600 w-4 h-4"
                        checked={pagedEmployees.length > 0 && pagedEmployees.every(emp => selectedIds.includes(emp.id))}
                        onChange={e => setSelectedIds(e.target.checked ? pagedEmployees.map(emp => emp.id) : [])}
                      />
                    </th>
                  )}
                  <th className="px-6 py-3"><SortableHeader label="Employee" sortKey="name" sortConfig={sortConfig} onSort={requestSort} /></th>
                  <th className="px-6 py-3"><SortableHeader label="Department & Designation" sortKey="department" sortConfig={sortConfig} onSort={requestSort} /></th>
                  <th className="px-6 py-3"><SortableHeader label="Category" sortKey="employeeCategory" sortConfig={sortConfig} onSort={requestSort} /></th>
                  <th className="px-6 py-3"><SortableHeader label="Employee Type" sortKey="employeeType" sortConfig={sortConfig} onSort={requestSort} /></th>
                  <th className="px-6 py-3"><SortableHeader label="Joining Date" sortKey="joiningDate" sortConfig={sortConfig} onSort={requestSort} /></th>
                  <th className="px-6 py-3"><SortableHeader label="Status" sortKey="isActive" sortConfig={sortConfig} onSort={requestSort} /></th>
                  <th className="px-6 py-3 text-right text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-700 bg-white dark:bg-gray-800">
                {filtered.length === 0 ? (
                  <tr><td colSpan={canDeleteMulti ? 8 : 7}><Empty /></td></tr>
                ) : pagedEmployees.map((emp) => (
                      <tr key={emp.id} data-record-id={emp.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors group">
                    {canDeleteMulti && (
                      <td className="px-6 py-4">
                        <input
                          type="checkbox"
                          className="accent-indigo-600 w-4 h-4"
                          checked={selectedIds.includes(emp.id)}
                          onChange={() => setSelectedIds(p => p.includes(emp.id) ? p.filter(id => id !== emp.id) : [...p, emp.id])}
                        />
                      </td>
                    )}
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-4">
                        <div className="w-10 h-10 rounded-lg bg-gray-100 dark:bg-gray-700 flex items-center justify-center text-gray-500 dark:text-gray-400 font-bold text-xs overflow-hidden border border-gray-200 dark:border-gray-600 group-hover:border-indigo-200 group-hover:bg-indigo-50 transition-colors">
                          {emp.profileImage ? <img src={emp.profileImage} className="w-full h-full object-cover" /> : <User size={18} />}
                        </div>
                        <div>
                          <p className="text-xs font-black text-gray-900 dark:text-white uppercase tracking-tight">{emp.name}</p>
                          <p className="text-[10px] font-bold text-indigo-600 uppercase mt-1 tracking-widest bg-indigo-50 dark:bg-indigo-900/20 px-2 py-0.5 rounded-sm w-fit">{emp.employeeCode}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col">
                        <span className="text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-tight">{emp.designation}</span>
                        <span className="text-[10px] font-medium text-gray-400 uppercase mt-1 tracking-wider">{emp.department}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                       <span className="text-[10px] font-black text-gray-500 dark:text-gray-400 uppercase bg-gray-100 dark:bg-gray-700 px-2.5 py-1 rounded-full border border-gray-200 dark:border-gray-600 tracking-tighter">
                          {emp.employeeCategory || 'STAFF'}
                       </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-[10px] font-black text-blue-600 dark:text-blue-300 uppercase bg-blue-50 dark:bg-blue-900/20 px-2.5 py-1 rounded-full border border-blue-100 dark:border-blue-800 tracking-tighter">
                        {getEmployeeTypeLabel(emp)}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col text-[10px] font-bold text-gray-500 uppercase tracking-widest">
                        <span>{new Date(emp.joiningDate).toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' })}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4"><Badge status={emp.isActive ? 'ACTIVE' : 'INACTIVE'} /></td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex justify-end gap-2 opacity-100 visible">
                        {canWrite && <button onClick={() => openEditModal(emp)} className="btn-secondary py-1.5 px-3 text-[10px] font-black uppercase tracking-widest" title="Edit Employee"><Edit3 size={14} /></button>}
                        {canWrite && canReactivateEmployee(emp) && (
                          <button 
                            onClick={() => setToggleModal({ open: true, employee: emp, targetStatus: true, reason: '' })}
                            className="btn-secondary py-1.5 px-3 text-[10px] font-black uppercase tracking-widest text-emerald-600 border-emerald-100 bg-emerald-50 hover:bg-emerald-600 hover:text-white"
                            title="Re-activate Personnel"
                          >
                            <ShieldCheck size={14} />
                          </button>
                        )}
                        <button onClick={() => openPrintPreview(emp)} className="btn-secondary py-1.5 px-3 text-[10px] font-black uppercase tracking-widest" title="Print Preview"><Printer size={14} /></button>
                        {canDeleteSingle && <button onClick={() => handleDeleteEmployee(emp.id)} className="btn-danger-icon" title="Delete Employee" aria-label={`Delete ${emp.name || 'employee'}`}><Trash2 size={14} /></button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <RecordPagination
            page={employeePagination.page}
            totalRecords={employeePagination.totalRecords}
            pageSize={employeePagination.pageSize}
            onPageChange={employeePagination.setPage}
            label="employees"
          />
        </div>
      )}

      <Modal open={modal} onClose={() => { setModal(false); resetDepartmentQuickAdd() }} title={editing ? 'Edit Employee' : 'Add Employee'} size="2xl">
        <div className="max-h-[80vh] overflow-y-auto px-1 py-4 custom-scrollbar">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-8">
            {[
              { label: 'Job Details', icon: Briefcase },
              { label: 'Identity & Contact', icon: Fingerprint },
              { label: 'Salary & Bank Details', icon: Wallet },
              { label: 'Employee Documents', icon: FileText }
            ].map((step, index) => {
              const Icon = step.icon
              const active = formStep === index
              return (
                <button
                  key={step.label}
                  type="button"
                  onClick={() => setFormStep(index)}
                  className={`flex items-center gap-3 rounded-lg border px-4 py-3 text-left transition-colors ${active ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300' : 'border-gray-200 bg-white text-gray-500 hover:border-indigo-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400'}`}
                >
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${active ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-500 dark:bg-gray-700'}`}>
                    <Icon size={15} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[9px] font-black uppercase tracking-widest">Page {index + 1}</span>
                    <span className="block truncate text-[11px] font-black uppercase tracking-wide">{step.label}</span>
                  </span>
                </button>
              )
            })}
          </div>

          {formStep === 0 && (
            <section className="space-y-4">
              <h3 className="flex items-center gap-2 text-[10px] font-black text-indigo-600 uppercase tracking-[0.2em] border-b pb-3 dark:border-gray-800"><Briefcase size={14}/> 1. Job Details</h3>
              <FormRow cols={3}>
                 <div>
                  <label className="label uppercase tracking-widest">Employee Code *</label>
                 <input
                    className={`input-field font-black opacity-100 ${editing ? 'bg-white text-gray-900 cursor-default dark:bg-gray-900 dark:text-white' : duplicateEmployee ? 'border-rose-500 bg-rose-50 text-rose-700 focus:border-rose-500 dark:bg-rose-500/10' : currentEmployeeCode ? 'border-emerald-300 focus:border-emerald-500' : ''}`}
                    value={form.employeeCode}
                    onChange={e => {
                      if (editing) return
                      set('employeeCode', e.target.value.toUpperCase())
                    }}
                    readOnly={!!editing}
                    title={editing ? 'Employee Code is locked after the employee record is saved' : undefined}
                  />
                  {duplicateEmployee ? (
                    <p className="mt-1 text-[10px] font-black uppercase tracking-widest text-rose-600">Already used by {duplicateEmployee.name}</p>
                  ) : null}
                 </div>
                 <div><label className="label uppercase tracking-widest">Full Name *</label><input className="input-field font-bold" value={form.name} onChange={e => set('name',e.target.value.toUpperCase())} /></div>
                 <div><label className="label uppercase tracking-widest">Father Name</label><input className="input-field font-bold" value={form.fatherName || ''} onChange={e => set('fatherName', e.target.value.toUpperCase())} /></div>
                 <SearchableSelect label="Employee Type" options={['Full-Time', 'Contract', 'Consultant', 'Intern'].map(n => ({ label: n, value: n }))} value={form.employeeType} onChange={v => set('employeeType', v)} />
                 <div>
                   <label className="label uppercase tracking-widest">Employment Status *</label>
                   <div className={`group flex h-[42px] select-none items-center justify-between rounded-xl border px-3 shadow-sm transition-all ${
                     form.isActive
                       ? 'border-emerald-400/45 bg-gradient-to-r from-emerald-500/15 via-emerald-500/8 to-slate-950/0 text-emerald-200 shadow-emerald-500/10 dark:border-emerald-400/35 dark:from-emerald-400/18 dark:via-emerald-400/8'
                       : 'border-rose-400/45 bg-gradient-to-r from-rose-500/15 via-rose-500/8 to-slate-950/0 text-rose-200 shadow-rose-500/10 dark:border-rose-400/35 dark:from-rose-400/18 dark:via-rose-400/8'
                   }`}>
                     <div className="flex items-center gap-2.5">
                       <span className={`relative flex h-7 w-7 items-center justify-center rounded-lg border ${
                         form.isActive
                           ? 'border-emerald-300/35 bg-emerald-400/15 text-emerald-300'
                           : 'border-rose-300/35 bg-rose-400/15 text-rose-300'
                       }`}>
                         <ShieldCheck size={15} />
                         <span className={`absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full ring-2 ring-[#121923] ${
                           form.isActive ? 'bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.85)]' : 'bg-rose-400 shadow-[0_0_12px_rgba(251,113,133,0.85)]'
                         }`} />
                       </span>
                       <span className="leading-none">
                         <span className="block text-[11px] font-black uppercase tracking-[0.16em] text-white dark:text-white">{form.isActive ? 'Active' : 'Inactive'}</span>
                         <span className={`mt-1 block text-[8px] font-black uppercase tracking-[0.2em] ${
                           form.isActive ? 'text-emerald-300/80' : 'text-rose-300/80'
                         }`}>{form.isActive ? 'Personnel Ready' : 'Personnel Closed'}</span>
                       </span>
                     </div>
                     <span className={`rounded-full px-2.5 py-1 text-[8px] font-black uppercase tracking-[0.2em] ${
                       form.isActive
                         ? 'bg-emerald-400/15 text-emerald-200 ring-1 ring-emerald-300/20'
                         : 'bg-rose-400/15 text-rose-200 ring-1 ring-rose-300/20'
                     }`}>
                       Auto
                     </span>
                   </div>
                 </div>
              </FormRow>
              <FormRow cols={3}>
                <div className="space-y-2">
                  <div className="flex items-end gap-2">
                    <div className="flex-1">
                      <SearchableSelect label="Department" placeholder="Select Department..." options={departments} value={form.department} labelKey="name" valueKey="name" onChange={v => set('department', v)} focusRef={departmentSelectRef} />
                    </div>
                    <button type="button" className="btn-secondary h-[42px] px-3" onClick={() => { resetDepartmentQuickAdd(); setShowDepartmentQuickAdd(true) }} title="Add Department"><Plus size={14} /></button>
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="flex items-end gap-2">
                    <div className="flex-1">
                      <SearchableSelect label="Designation" placeholder="Select Designation..." options={designations} value={form.designation} labelKey="name" valueKey="name" onChange={v => set('designation', v)} focusRef={designationSelectRef} />
                    </div>
                    <button type="button" className="btn-secondary h-[42px] px-3" onClick={() => { resetDepartmentQuickAdd(); setShowDesignationQuickAdd(true) }} title="Add Designation"><Plus size={14} /></button>
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="flex items-end gap-2">
                    <div className="flex-1">
                      <SearchableSelect label="Category" placeholder="Select Category..." options={categories} value={form.employeeCategory} labelKey="name" valueKey="name" onChange={v => set('employeeCategory', v)} focusRef={categorySelectRef} />
                    </div>
                    <button type="button" className="btn-secondary h-[42px] px-3" onClick={() => { resetDepartmentQuickAdd(); setShowCategoryQuickAdd(true) }} title="Add Category"><Plus size={14} /></button>
                  </div>
                </div>
              </FormRow>
            </section>
          )}

          {formStep === 1 && (
            <section className="space-y-4">
              <h3 className="flex items-center gap-2 text-[10px] font-black text-indigo-600 uppercase tracking-[0.2em] border-b pb-3 dark:border-gray-800"><Fingerprint size={14}/> 2. Identity & Contact</h3>
              <div className="flex items-center gap-6 p-5 bg-gray-50 dark:bg-gray-900 rounded-lg border border-gray-100 dark:border-gray-800">
                <div className="relative group">
                  <div className="w-24 h-24 rounded-lg bg-white dark:bg-black overflow-hidden border-2 border-dashed border-gray-300 dark:border-gray-700 flex items-center justify-center transition-colors group-hover:border-indigo-400">
                    {form.profileImage ? <img src={form.profileImage} className="w-full h-full object-cover" /> : <ImageIcon size={24} className="text-gray-400" />}
                  </div>
                  <button type="button" onClick={() => imgInputRef.current?.click()} className="absolute -bottom-2 -right-2 bg-indigo-600 text-white p-2 rounded-lg shadow-xl transition-colors hover:bg-indigo-700 active:scale-95"><Plus size={14} /></button>
                  <input type="file" ref={imgInputRef} className="hidden" accept="image/*" onChange={(e) => { const file = e.target.files[0]; if (file) { const reader = new FileReader(); reader.onload = (evt) => set('profileImage', evt.target.result); reader.readAsDataURL(file); } }} />
                </div>
                <div className="flex-1">
                  <p className="text-[10px] font-black text-gray-900 dark:text-white uppercase tracking-widest">Employee Photo</p>
                  <p className="text-[10px] text-gray-400 mt-1 uppercase tracking-tight">PNG or JPG</p>
                  {form.profileImage && <button type="button" onClick={() => set('profileImage', null)} className="text-[9px] font-black text-rose-500 uppercase mt-3 hover:underline tracking-widest flex items-center gap-1"><Trash2 size={10}/> REMOVE PHOTO</button>}
                </div>
              </div>
              <FormRow cols={2}>
                <div>
                  <label className="label uppercase tracking-widest">Aadhar Number</label>
                  <input
                    className={`input-field font-mono font-bold ${duplicateAadharEmployee ? 'border-rose-500 bg-rose-50 text-rose-700 focus:border-rose-500 dark:bg-rose-500/10' : currentAadharNumber.length === 12 ? 'border-emerald-300 focus:border-emerald-500' : ''}`}
                    maxLength={14}
                    placeholder="1111-2222-3333"
                    value={formatAadharInput(form.aadharNumber)}
                    onChange={e => set('aadharNumber', formatAadharInput(e.target.value))}
                  />
                  {duplicateAadharEmployee ? (
                    <p className="mt-1 text-[10px] font-black uppercase tracking-widest text-rose-600">Already used by {duplicateAadharEmployee.name}</p>
                  ) : null}
                </div>
                <div>
                  <label className="label uppercase tracking-widest">PAN Number</label>
                  <input
                    className={`input-field font-mono font-black ${duplicatePanEmployee ? 'border-rose-500 bg-rose-50 text-rose-700 focus:border-rose-500 dark:bg-rose-500/10' : currentPanValid ? 'border-emerald-300 focus:border-emerald-500' : ''}`}
                    maxLength={12}
                    placeholder="AAAAA-1111-B"
                    value={formatPanInput(form.panNumber)}
                    onChange={e => set('panNumber', formatPanInput(e.target.value))}
                  />
                  {duplicatePanEmployee ? (
                    <p className="mt-1 text-[10px] font-black uppercase tracking-widest text-rose-600">Already used by {duplicatePanEmployee.name}</p>
                  ) : null}
                </div>
              </FormRow>
              <FormRow cols={4}>
                <div><label className="label uppercase tracking-widest">Official Email</label><input type="email" className="input-field font-bold" value={form.email} onChange={e => set('email',e.target.value.toLowerCase())} /></div>
                <div><label className="label uppercase tracking-widest">Mobile Number</label><input className="input-field font-bold" value={form.phone} onChange={e => set('phone',e.target.value)} /></div>
                <div>
                  <label className="label uppercase tracking-widest">Alternative Number</label>
                  <input
                    className="input-field font-mono font-black"
                    maxLength={10}
                    value={form.alternativeNumber}
                    onChange={e => set('alternativeNumber', e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="10 digit number"
                  />
                </div>
                <CalendarPicker label="Date of Birth" value={form.dateOfBirth} onChange={v => set('dateOfBirth', v)} placement="top" />
              </FormRow>
              <FormRow cols={4}>
                <div>
                  <label className="label uppercase tracking-widest">Biometric ID</label>
                  <input
                    className={`input-field font-mono font-black uppercase ${duplicateBiometricEmployee ? 'border-rose-500 bg-rose-50 text-rose-700 focus:border-rose-500 dark:bg-rose-500/10' : currentBiometricId ? 'border-emerald-300 focus:border-emerald-500' : ''}`}
                    value={form.biometricId}
                    onChange={e => set('biometricId', e.target.value.replace(/[-\s]/g, '').toUpperCase())}
                    placeholder="MACHINE USER ID"
                  />
                  {duplicateBiometricEmployee ? (
                    <p className="mt-1 text-[10px] font-black uppercase tracking-widest text-rose-600">Already used by {duplicateBiometricEmployee.name}</p>
                  ) : null}
                </div>
                <div>
                  <label className="label uppercase tracking-widest">PF / UAN Number</label>
                  <input
                    className={`input-field font-mono font-black uppercase ${duplicateUanEmployee ? 'border-rose-500 bg-rose-50 text-rose-700 focus:border-rose-500 dark:bg-rose-500/10' : currentUanNumber ? 'border-emerald-300 focus:border-emerald-500' : ''}`}
                    value={form.uanNumber}
                    onChange={e => set('uanNumber', e.target.value.replace(/[-\s]/g, '').toUpperCase())}
                    placeholder="PF / UAN NUMBER"
                  />
                  {duplicateUanEmployee ? (
                    <p className="mt-1 text-[10px] font-black uppercase tracking-widest text-rose-600">Already used by {duplicateUanEmployee.name}</p>
                  ) : null}
                </div>
                <div>
                  <label className="label uppercase tracking-widest">Member ID</label>
                  <input
                    className={`input-field font-mono font-black uppercase ${duplicateMemberEmployee ? 'border-rose-500 bg-rose-50 text-rose-700 focus:border-rose-500 dark:bg-rose-500/10' : currentMemberId ? 'border-emerald-300 focus:border-emerald-500' : ''}`}
                    value={form.memberId}
                    onChange={e => set('memberId', e.target.value.replace(/[-\s]/g, '').toUpperCase())}
                    placeholder="PF MEMBER ID"
                  />
                  {duplicateMemberEmployee ? (
                    <p className="mt-1 text-[10px] font-black uppercase tracking-widest text-rose-600">Already used by {duplicateMemberEmployee.name}</p>
                  ) : null}
                </div>
                <div>
                  <label className="label uppercase tracking-widest">ESI Number</label>
                  <input
                    className={`input-field font-mono font-black uppercase ${duplicateEsiEmployee ? 'border-rose-500 bg-rose-50 text-rose-700 focus:border-rose-500 dark:bg-rose-500/10' : currentEsiNumber ? 'border-emerald-300 focus:border-emerald-500' : ''}`}
                    value={form.esiNumber}
                    onChange={e => set('esiNumber', e.target.value.replace(/[-\s]/g, '').toUpperCase())}
                    placeholder="ESI NUMBER"
                  />
                  {duplicateEsiEmployee ? (
                    <p className="mt-1 text-[10px] font-black uppercase tracking-widest text-rose-600">Already used by {duplicateEsiEmployee.name}</p>
                  ) : null}
                </div>
              </FormRow>
            </section>
          )}

          {formStep === 2 && (
            <section className="space-y-4">
              <h3 className="flex items-center gap-2 text-[10px] font-black text-indigo-600 uppercase tracking-[0.2em] border-b pb-3 dark:border-gray-800"><Wallet size={14}/> 3. Salary & Bank Details</h3>
              <FormRow cols={3}>
                <div><label className="label uppercase tracking-widest">Bank Name</label><input className="input-field font-bold" value={form.bankName} onChange={e => set('bankName',e.target.value.toUpperCase())} /></div>
                <div><label className="label uppercase tracking-widest">Account Number</label><input className="input-field font-mono font-black" value={form.accountNo} onChange={e => set('accountNo',e.target.value)} /></div>
                <div><label className="label uppercase tracking-widest">IFSC Code</label><input className="input-field font-mono font-black" value={form.ifscCode} onChange={e => set('ifscCode',e.target.value.toUpperCase())} /></div>
              </FormRow>
              <FormRow cols={3}>
                <div><label className="label uppercase tracking-widest">Salary</label><div className="relative"><span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 font-bold">Rs.</span><input type="number" className="input-field pl-10 font-black" value={form.salary} onChange={e => set('salary',e.target.value)} /></div></div>
                <SearchableSelect label="Payment Mode" options={['Bank Transfer', 'Direct Cash', 'Cheque'].map(m => ({ label: m, value: m }))} value={form.paymode} onChange={v => set('paymode', v)} />
                <CalendarPicker label="Joining Date" value={form.joiningDate} onChange={v => set('joiningDate', v)} placement="top" />
              </FormRow>
            </section>
          )}

          {formStep === 3 && (
            <section className="space-y-4">
              <div className="flex items-center justify-between gap-4 border-b pb-3 dark:border-gray-800">
                <h3 className="flex items-center gap-2 text-[10px] font-black text-indigo-600 uppercase tracking-[0.2em]"><FileText size={14}/> 4. Employee Documents</h3>
                <button type="button" onClick={addDocumentRow} className="btn-secondary py-2 px-3 text-[10px] font-black uppercase tracking-widest"><Plus size={13}/> Add Row</button>
              </div>

              <div className="space-y-3">
                {documentRows.map((row, index) => (
                  <div key={row.id} className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)_auto] gap-3 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4">
                    <div>
                      <label className="label uppercase tracking-widest">Document Name {index + 1}</label>
                      <input
                        className="input-field font-bold"
                        placeholder="Aadhar, PAN, 10th Marksheet, Offer Letter..."
                        value={row.label}
                        onChange={e => updateDocumentLabel(row.id, e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="label uppercase tracking-widest">File</label>
                      {row.file ? (
                        <div className="flex items-center gap-3 rounded-md border border-indigo-100 dark:border-indigo-500/20 bg-gray-50 dark:bg-gray-900 px-3 py-2">
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-md bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
                            {row.file.type?.startsWith('image/') ? <img src={row.previewUrl} className="h-full w-full object-cover" /> : <FileText size={20} className="text-indigo-500" />}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[11px] font-bold text-gray-900 dark:text-white">{row.file.name}</p>
                            <p className="text-[9px] font-bold text-gray-400 uppercase">{formatBytes(row.file.size)}</p>
                          </div>
                          <a href={row.previewUrl} target="_blank" rel="noreferrer" className="btn-secondary py-1.5 px-3 text-[10px] font-black uppercase tracking-widest"><Eye size={13}/> Preview</a>
                          <button type="button" onClick={() => saveDocumentRow(row)} disabled={documentSavingId === row.id} className="btn-primary py-1.5 px-3 text-[10px] font-black uppercase tracking-widest"><Upload size={13}/> {documentSavingId === row.id ? 'Saving...' : 'Save'}</button>
                          <button type="button" onClick={() => removeDocumentFile(row.id)} className="p-2 rounded-md text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10" title="Remove selected file"><X size={14} /></button>
                        </div>
                      ) : (
                        <>
                          <label
                            htmlFor={`employee-document-file-${row.id}`}
                            role="button"
                            tabIndex={0}
                            className="flex h-[42px] cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-gray-300 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-[10px] font-black uppercase tracking-widest text-gray-500 hover:border-indigo-400 hover:text-indigo-600 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 transition-colors"
                            onKeyDown={(event) => {
                              if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault()
                                document.getElementById(`employee-document-file-${row.id}`)?.click()
                              }
                            }}
                          >
                            <Upload size={14} />
                            Choose File
                          </label>
                          <input
                            id={`employee-document-file-${row.id}`}
                            type="file"
                            className="hidden"
                            accept=".pdf,.jpg,.jpeg,.png"
                            tabIndex={-1}
                            onChange={e => handleDocumentSelect(row.id, e.target.files?.[0])}
                          />
                        </>
                      )}
                    </div>
                    <button type="button" onClick={() => removeDocumentRow(row.id)} className="self-end h-[42px] rounded-md border border-rose-100 bg-rose-50 px-3 text-rose-600 hover:bg-rose-600 hover:text-white dark:border-rose-500/20 dark:bg-rose-500/10" title="Remove row">
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>

              <div className="rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden">
                <div className="flex items-center justify-between bg-gray-50 dark:bg-gray-900 px-4 py-3 border-b border-gray-100 dark:border-gray-700">
                  <p className="text-[10px] font-black uppercase tracking-widest text-gray-700 dark:text-gray-200">Saved Documents</p>
                  <span className="text-[10px] font-bold text-gray-400">{existingDocuments.length} file(s)</span>
                </div>
                {documentsLoading ? (
                  <div className="px-4 py-5 text-[11px] font-bold text-gray-400 uppercase tracking-widest">Loading documents...</div>
                ) : existingDocuments.length === 0 ? (
                  <div className="px-4 py-5 text-[11px] font-bold text-gray-400 uppercase tracking-widest">No saved documents yet</div>
                ) : (
                  <div className="divide-y divide-gray-100 dark:divide-gray-700 bg-white dark:bg-gray-800">
                    {existingDocuments.map(doc => (
                      <div key={doc.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-gray-900 dark:text-white truncate">{doc.customCategory || doc.documentCategory}</p>
                          <p className="text-[10px] font-medium text-gray-400 truncate">{doc.fileName} - {formatBytes(doc.fileSize)}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <a href={doc.fileUrl} target="_blank" rel="noreferrer" className="btn-secondary py-1.5 px-3 text-[10px] font-black uppercase tracking-widest"><Eye size={13}/> Preview</a>
                          {canDeleteSingle && <button type="button" onClick={() => deleteExistingDocument(doc.id)} className="btn-secondary py-1.5 px-3 text-[10px] font-black text-rose-600 uppercase tracking-widest"><Trash2 size={13}/> Delete</button>}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-8 border-t dark:border-gray-800 sticky bottom-0 bg-white dark:bg-gray-900 py-4 -mx-1 px-4 z-10 mt-8">
            <button type="button" className="btn-secondary" onClick={() => { setModal(false); resetDepartmentQuickAdd() }} disabled={saving}>Cancel</button>
            <div className="flex justify-end gap-3">
              {formStep > 0 && <button type="button" className="btn-secondary px-5" onClick={() => setFormStep(s => Math.max(0, s - 1))} disabled={saving}><ArrowLeft size={14}/> Previous</button>}
              {formStep < 3 ? (
                <button ref={nextButtonRef} type="button" className="btn-primary px-8" onClick={goNextStep} disabled={saving || hasDuplicateIdentity}>Next <ArrowRight size={14}/></button>
              ) : (
                <button type="button" className="btn-primary px-12" onClick={save} disabled={saving || hasDuplicateIdentity}>{saving ? 'Saving...' : 'Save Employee'}</button>
              )}
            </div>
          </div>
        </div>
      </Modal>

      {modal && showDepartmentQuickAdd && (
        <div className="fixed inset-0 z-[1100] flex items-center justify-center overflow-hidden px-3 py-6 sm:px-5 sm:py-8 lg:px-8 lg:py-10">
          <div className="absolute inset-0 bg-gray-900/45" onClick={() => { if (!addingDepartment) closeQuickAddAndFocus(departmentSelectRef) }} />
          <div ref={quickAddDialogRef} role="dialog" aria-modal="true" className="relative w-full max-w-xl max-h-[calc(100vh-3rem)] overflow-hidden rounded-[24px] border border-gray-200 bg-white shadow-2xl dark:border-gray-700 dark:bg-gray-800 sm:max-h-[calc(100vh-4rem)] lg:max-h-[calc(100vh-5rem)]" onKeyDown={e => handleQuickAddTrapKeyDown(e, () => { if (!addingDepartment) closeQuickAddAndFocus(departmentSelectRef) })} onMouseDown={e => e.stopPropagation()} onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4 dark:border-gray-700">
              <div>
                <h3 className="text-sm font-black uppercase tracking-wider text-gray-900 dark:text-white">Add Department</h3>
                <p className="mt-1 text-[10px] font-bold uppercase tracking-widest text-gray-400">Employee form stays open</p>
              </div>
              <button type="button" className="btn-secondary px-3 py-2" onClick={() => closeQuickAddAndFocus(departmentSelectRef)} disabled={addingDepartment}><X size={14} /></button>
            </div>
            <div className="space-y-4 p-6" onKeyDown={e => handleQuickAddFormKeyDown(e, saveQuickDepartment)}>
              <div>
                <label className="label uppercase tracking-widest">Department Name *</label>
                <input className="input-field font-bold uppercase" value={newDepartment.name} onChange={e => setNewDepartment(p => ({ ...p, name: e.target.value.toUpperCase() }))} placeholder="e.g. PRODUCTION" autoFocus />
              </div>
              <div>
                <label className="label uppercase tracking-widest">Location</label>
                <input className="input-field font-bold uppercase" value={newDepartment.location} onChange={e => setNewDepartment(p => ({ ...p, location: e.target.value.toUpperCase() }))} placeholder="e.g. PLANT 1" />
              </div>
              <div className="flex justify-end gap-3 border-t border-gray-100 pt-5 dark:border-gray-700">
                <button type="button" className="btn-secondary px-8" onClick={() => closeQuickAddAndFocus(departmentSelectRef)} disabled={addingDepartment}>Cancel</button>
                <button type="button" className="btn-primary px-10" onClick={saveQuickDepartment} disabled={addingDepartment}>{addingDepartment ? 'Saving...' : 'Save Department'}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {modal && showDesignationQuickAdd && (
        <div className="fixed inset-0 z-[1100] flex items-center justify-center overflow-hidden px-3 py-6 sm:px-5 sm:py-8 lg:px-8 lg:py-10">
          <div className="absolute inset-0 bg-gray-900/45" onClick={() => { if (!addingDesignation) closeQuickAddAndFocus(designationSelectRef) }} />
          <div ref={quickAddDialogRef} role="dialog" aria-modal="true" className="relative w-full max-w-xl max-h-[calc(100vh-3rem)] overflow-hidden rounded-[24px] border border-gray-200 bg-white shadow-2xl dark:border-gray-700 dark:bg-gray-800 sm:max-h-[calc(100vh-4rem)] lg:max-h-[calc(100vh-5rem)]" onKeyDown={e => handleQuickAddTrapKeyDown(e, () => { if (!addingDesignation) closeQuickAddAndFocus(designationSelectRef) })} onMouseDown={e => e.stopPropagation()} onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4 dark:border-gray-700">
              <div>
                <h3 className="text-sm font-black uppercase tracking-wider text-gray-900 dark:text-white">Add Designation</h3>
                <p className="mt-1 text-[10px] font-bold uppercase tracking-widest text-gray-400">Employee form stays open</p>
              </div>
              <button type="button" className="btn-secondary px-3 py-2" onClick={() => closeQuickAddAndFocus(designationSelectRef)} disabled={addingDesignation}><X size={14} /></button>
            </div>
            <div className="space-y-4 p-6" onKeyDown={e => handleQuickAddFormKeyDown(e, saveQuickDesignation)}>
              <div>
                <label className="label uppercase tracking-widest">Designation Name *</label>
                <input className="input-field font-bold uppercase" value={newDesignation.name} onChange={e => setNewDesignation({ name: e.target.value.toUpperCase() })} placeholder="e.g. SENIOR MANAGER" autoFocus />
              </div>
              <div className="flex justify-end gap-3 border-t border-gray-100 pt-5 dark:border-gray-700">
                <button type="button" className="btn-secondary px-8" onClick={() => closeQuickAddAndFocus(designationSelectRef)} disabled={addingDesignation}>Cancel</button>
                <button type="button" className="btn-primary px-10" onClick={saveQuickDesignation} disabled={addingDesignation}>{addingDesignation ? 'Saving...' : 'Save Designation'}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {modal && showCategoryQuickAdd && (
        <div className="fixed inset-0 z-[1100] flex items-center justify-center overflow-hidden px-3 py-6 sm:px-5 sm:py-8 lg:px-8 lg:py-10">
          <div className="absolute inset-0 bg-gray-900/45" onClick={() => { if (!addingCategory) closeQuickAddAndFocus(categorySelectRef) }} />
          <div ref={quickAddDialogRef} role="dialog" aria-modal="true" className="relative w-full max-w-xl max-h-[calc(100vh-3rem)] overflow-hidden rounded-[24px] border border-gray-200 bg-white shadow-2xl dark:border-gray-700 dark:bg-gray-800 sm:max-h-[calc(100vh-4rem)] lg:max-h-[calc(100vh-5rem)]" onKeyDown={e => handleQuickAddTrapKeyDown(e, () => { if (!addingCategory) closeQuickAddAndFocus(categorySelectRef) })} onMouseDown={e => e.stopPropagation()} onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4 dark:border-gray-700">
              <div>
                <h3 className="text-sm font-black uppercase tracking-wider text-gray-900 dark:text-white">Add Category</h3>
                <p className="mt-1 text-[10px] font-bold uppercase tracking-widest text-gray-400">Employee form stays open</p>
              </div>
              <button type="button" className="btn-secondary px-3 py-2" onClick={() => closeQuickAddAndFocus(categorySelectRef)} disabled={addingCategory}><X size={14} /></button>
            </div>
            <div className="space-y-4 p-6" onKeyDown={e => handleQuickAddFormKeyDown(e, saveQuickCategory)}>
              <div>
                <label className="label uppercase tracking-widest">Category Name *</label>
                <input className="input-field font-bold uppercase" value={newCategory.name} onChange={e => setNewCategory({ name: e.target.value.toUpperCase() })} placeholder="e.g. STAFF" autoFocus />
              </div>
              <div className="flex justify-end gap-3 border-t border-gray-100 pt-5 dark:border-gray-700">
                <button type="button" className="btn-secondary px-8" onClick={() => closeQuickAddAndFocus(categorySelectRef)} disabled={addingCategory}>Cancel</button>
                <button type="button" className="btn-primary px-10" onClick={saveQuickCategory} disabled={addingCategory}>{addingCategory ? 'Saving...' : 'Save Category'}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      <Modal open={printModal} onClose={() => setPrintModal(false)} title="Employee Print Preview" size="2xl">
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 px-4 py-3">
            <div>
              <p className="text-xs font-black uppercase tracking-widest text-gray-900 dark:text-white">{printEmployee?.name || 'Employee Dossier'}</p>
              <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">{printEmployee?.employeeCode || 'Preview'}</p>
            </div>
            <button type="button" className="btn-primary px-6" onClick={handlePrint} disabled={printLoading || !printEmployee}>
              <Printer size={15} /> Print
            </button>
          </div>

          {printLoading ? (
            <Spinner />
          ) : (
            <div className="max-h-[72vh] overflow-auto rounded-lg bg-gray-100 dark:bg-gray-900 p-4">
              <div ref={printRef}>
                <EmployeeDossierTemplate employee={printEmployee} documents={printDocuments} />
              </div>
            </div>
          )}
        </div>
      </Modal>
      
      <Modal 
        open={toggleModal.open} 
        onClose={() => setToggleModal({ ...toggleModal, open: false })} 
        title="Personnel Re-Activation Authorization" 
        size="lg"
      >
        <div className="space-y-6 py-6">
          <div className="p-4 rounded-xl bg-emerald-50/50 dark:bg-emerald-900/10 border border-emerald-100 dark:border-emerald-800 flex items-start gap-4">
             <ShieldCheck size={20} className="text-emerald-600 mt-0.5" />
             <div>
               <p className="text-[11px] font-black text-emerald-900 dark:text-emerald-200 uppercase tracking-widest mb-1">Re-Activation Protocol</p>
               <p className="text-[10px] font-bold text-gray-500 leading-relaxed uppercase tracking-wider">You are re-activating <span className="text-emerald-700">{toggleModal.employee?.name}</span>. This action must be accompanied by a valid justification for personnel re-instatement.</p>
             </div>
          </div>
          <div>
            <label className="label uppercase tracking-widest text-emerald-600 font-black">Justification for Re-Activation *</label>
            <textarea className="input-field h-32 font-bold border-emerald-100 focus:border-emerald-300 focus:ring-emerald-200" value={toggleModal.reason} onChange={e => setToggleModal(p => ({ ...p, reason: e.target.value.toUpperCase() }))} placeholder="Explain why this employee is being re-activated in the system..." />
          </div>
          <div className="flex justify-end gap-3 pt-6 border-t dark:border-gray-800">
            <button className="btn-secondary" onClick={() => setToggleModal({ ...toggleModal, open: false })}>Cancel</button>
            <button className="btn-primary px-12 bg-emerald-600 hover:bg-emerald-700 border-emerald-600" onClick={handleToggleStatus}>Authorize Re-Activation</button>
          </div>
        </div>
      </Modal>
    </div>
  )
}



