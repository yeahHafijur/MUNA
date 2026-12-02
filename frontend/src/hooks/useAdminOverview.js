import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { adminToday, fetchAdminJSON } from '../utils/adminWorkspace';

export function useAdminOverview() {
    const { user } = useAuth();
    const date = adminToday();
    return useQuery({
        queryKey: ['admin-overview', date, user?._id],
        enabled: user?.role === 'super_admin',
        queryFn: ({ signal }) =>
            fetchAdminJSON('/api/admin/overview?date=' + date, { signal }),
        staleTime: 15000,
        refetchInterval: 30000,
    });
}
