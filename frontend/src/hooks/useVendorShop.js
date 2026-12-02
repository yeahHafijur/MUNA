import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../context/AuthContext";
import { fetchVendorJSON } from "../utils/vendorWorkspace";

export function useVendorShop() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["my-shop", user?._id],
    queryFn: ({ signal }) => fetchVendorJSON("/api/shops/my-shop", { signal }),
    enabled: user?.role === "vendor",
    retry: (count, error) =>
      ![401, 403, 404].includes(error.status) && count < 1,
    refetchOnWindowFocus: true,
    refetchInterval: 60000,
    refetchIntervalInBackground: false,
  });
}

export function useVendorStats(enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["vendor-hub-stats", user?._id],
    queryFn: ({ signal }) =>
      fetchVendorJSON("/api/orders/vendor/stats", { signal }),
    enabled: enabled && user?.role === "vendor",
    staleTime: 20000,
    refetchInterval: 30000,
    refetchOnWindowFocus: true,
    refetchIntervalInBackground: false,
  });
}
