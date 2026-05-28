import { useSelector } from 'react-redux';
import { findModulePermission } from '../utils/moduleAliases';

export const usePermissions = (moduleName) => {
    const { user } = useSelector(s => s.auth);
    
    if (!user) return { canRead: false, canWrite: false, canExecute: false, canImport: false, canExport: false, canDeleteSingle: false, canDeleteMulti: false };
    if (user.role === 'ADMIN') return { canRead: true, canWrite: true, canExecute: true, canImport: true, canExport: true, canDeleteSingle: true, canDeleteMulti: true };

    const perm = findModulePermission(user.permissions || [], moduleName);
    
    return {
        canRead: !!perm?.canRead,
        canWrite: !!perm?.canWrite,
        canExecute: !!perm?.canExecute,
        canImport: !!perm?.canImport,
        canExport: !!perm?.canExport,
        canDeleteSingle: !!perm?.canDeleteSingle,
        canDeleteMulti: !!perm?.canDeleteMulti
    };
};
