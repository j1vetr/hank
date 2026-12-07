import { useState, useEffect, useMemo } from 'react';
import { useLocation, Link } from 'wouter';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/hooks/use-toast';
import { getCampaignPresentation } from '@shared/campaignDisplay';
import OrdersPanel from './AdminOrdersPanel';
import TrendyolPanel from '@/components/trendyol/TrendyolPanel';
import { TrendyolBadge, TrendyolBulkSend, trendyolStatusByProduct, useTrendyolDashboard } from '@/components/trendyol/TrendyolProductList';
import VariantSkuCheckDialog from '@/components/admin/VariantSkuCheckDialog';
import BulkVariantSkuCheckDialog from '@/components/admin/BulkVariantSkuCheckDialog';
import { matchesAdminProductSearch } from '@/components/admin/adminProductSearch';
import BizimHesapCollectionSettings from '@/components/admin/BizimHesapCollectionSettings';
import OrderPriceSummary from '@/components/admin/OrderPriceSummary';
import PartnerAdminPanel from '@/components/partner/PartnerAdminPanel';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
  LayoutDashboard, 
  Package, 
  ShoppingCart, 
  Grid3x3, 
  Users, 
  LogOut,
  Plus,
  Edit,
  Trash2,
  Search,
  Eye,
  X,
  TrendingUp,
  DollarSign,
  Clock,
  ChevronLeft,
  ChevronRight,
  Upload,
  ImageIcon,
  Loader2,
  GripVertical,
  Link2,
  RefreshCw,
  CheckCircle2,
  XCircle,
  AlertCircle,
  ExternalLink,
  BarChart3,
  Warehouse,
  Megaphone,
  Tag,
  Mail,
  AlertTriangle,
  ArrowUpRight,
  ArrowDownRight,
  Truck,
  FileText,
  MessageSquare,
  Calendar,
  Settings,
  Send,
  Server,
  Database,
  RotateCcw,
  UserCircle,
  Download,
  ChevronDown,
  ChevronUp,
  Check,
  Building2,
  ClipboardList,
  Phone,
  MapPin,
  Sparkles,
  Wand2,
  Bot,
  BrainCircuit,
  Ruler,
  Copy,
  Menu,
  Globe,
  UserPlus,
  TrendingDown,
  ShoppingBag,
  BadgePercent,
  Star,
  Award,
  Home
} from 'lucide-react';

interface Product {
  id: string;
  name: string;
  slug: string;
  description?: string;
  sku?: string;
  basePrice: string;
  categoryId: string;
  categoryIds?: string[];
  images: string[];
  availableSizes: string[];
  availableColors: { name: string; hex: string }[];
  isActive: boolean;
  isFeatured: boolean;
  isNew: boolean;
  isArchived?: boolean;
  relatedProductIds?: string[];
  createdAt: string;
}

interface Category {
  id: string;
  name: string;
  slug: string;
  image: string;
  displayOrder: number;
}

interface Order {
  id: string;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: {
    address: string;
    city: string;
    district: string;
    postalCode: string;
  };
  total: string;
  status: string;
  createdAt: string;
}

interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  createdAt: string;
}

interface Stats {
  totalProducts: number;
  totalCategories: number;
  totalOrders: number;
  totalUsers: number;
  totalRevenue: number;
  pendingOrders: number;
}

interface ProductVariant {
  id: string;
  productId: string;
  size: string;
  color: string;
  price: string;
  stock: number;
}

type TabType = 'dashboard' | 'products' | 'categories' | 'orders' | 'users' | 'woocommerce' | 'trendyol' | 'analytics' | 'inventory' | 'marketing' | 'influencers' | 'dealers' | 'quotes' | 'settings' | 'database' | 'ai-descriptions' | 'ai-chatbot' | 'size-charts' | 'menu' | 'abandoned-carts';

interface Dealer {
  id: string;
  name: string;
  email: string;
  phone: string;
  contactPerson: string;
  address: string | null;
  status: string;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

interface Quote {
  id: string;
  quoteNumber: string;
  dealerId: string;
  status: string;
  validUntil: string | null;
  paymentTerms: string | null;
  notes: string | null;
  subtotal: string;
  discountTotal: string;
  grandTotal: string;
  includesVat: boolean;
  sentAt: string | null;
  acceptedAt: string | null;
  rejectedAt: string | null;
  createdAt: string;
  dealer?: Dealer;
  itemCount?: number;
}

interface QuoteItem {
  id: string;
  quoteId: string;
  productId: string;
  variantId: string | null;
  productName: string;
  productSku: string | null;
  productImage: string | null;
  variantDetails: string | null;
  quantity: number;
  unitPrice: string;
  discountPercent: string;
  lineTotal: string;
}

interface WooSettings {
  id: string;
  siteUrl: string;
  consumerKey: string;
  consumerSecret: string;
  isActive: boolean;
  lastSync: string | null;
}

interface WooSyncLog {
  id: string;
  status: string;
  productsImported: number;
  categoriesImported: number;
  imagesDownloaded: number;
  errors: string[];
  startedAt: string;
  completedAt: string | null;
}

export default function AdminDashboard() {
  const [, setLocation] = useLocation();
  const [activeTab, setActiveTab] = useState<TabType>(() => {
    const params = new URLSearchParams(window.location.search);
    const tab = params.get('tab');
    if (tab && ['dashboard', 'products', 'categories', 'orders', 'users', 'woocommerce', 'trendyol', 'analytics', 'inventory', 'marketing', 'influencers', 'dealers', 'quotes', 'settings', 'database', 'abandoned-carts'].includes(tab)) {
      return tab as TabType;
    }
    return 'dashboard';
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [productListTab, setProductListTab] = useState<'active' | 'archived'>('active');
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [skuCheckProductId, setSkuCheckProductId] = useState<string | null>(null);
  const [showBulkSkuCheck, setShowBulkSkuCheck] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [viewingOrder, setViewingOrder] = useState<Order | null>(null);
  const [viewingUser, setViewingUser] = useState<User | null>(null);
  const [showProductModal, setShowProductModal] = useState(false);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [showBulkPriceModal, setShowBulkPriceModal] = useState(false);
  const [showBulkBadgeModal, setShowBulkBadgeModal] = useState(false);
  const [showBulkAIModal, setShowBulkAIModal] = useState(false);
  const [bulkAIStyle, setBulkAIStyle] = useState('sporty');
  const [bulkAICategory, setBulkAICategory] = useState('');
  const [bulkAIOnlyEmpty, setBulkAIOnlyEmpty] = useState(true);
  const [bulkAIOverwrite, setBulkAIOverwrite] = useState(false);
  const [bulkAIProgress, setBulkAIProgress] = useState<{running: boolean; done: boolean; message: string; results?: any[]}>({running: false, done: false, message: ''});
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: adminUser, isLoading: userLoading } = useQuery({
    queryKey: ['admin', 'me'],
    queryFn: async () => {
      const response = await fetch('/api/admin/me');
      if (!response.ok) throw new Error('Not authenticated');
      return response.json();
    },
    retry: false,
  });

  const { data: stats } = useQuery<Stats>({
    queryKey: ['admin', 'stats'],
    queryFn: async () => {
      const response = await fetch('/api/admin/stats', { credentials: 'include' });
      if (!response.ok) return null;
      return response.json();
    },
    enabled: !!adminUser,
    refetchInterval: 30000,
  });

  const { data: products = [], isLoading: productsLoading, isError: productsError, refetch: refetchProducts } = useQuery<Product[]>({
    queryKey: ['admin', 'products'],
    queryFn: async () => {
      const response = await fetch('/api/admin/products');
      if (!response.ok) throw new Error('Ürünler yüklenemedi');
      return response.json();
    },
    enabled: !!adminUser,
  });

  const { data: allVariants = [] } = useQuery<any[]>({
    queryKey: ['admin-inventory'],
    queryFn: async () => {
      const res = await fetch('/api/admin/inventory', { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch inventory');
      return res.json();
    },
    enabled: !!adminUser,
  });

  const { data: categories = [] } = useQuery<Category[]>({
    queryKey: ['admin', 'categories'],
    queryFn: async () => {
      const response = await fetch('/api/categories');
      return response.json();
    },
    enabled: !!adminUser,
  });

  const { data: orders = [], refetch: refetchOrders } = useQuery<Order[]>({
    queryKey: ['admin', 'orders'],
    queryFn: async () => {
      const response = await fetch('/api/admin/orders');
      return response.json();
    },
    enabled: !!adminUser,
    refetchInterval: 30000,
    refetchIntervalInBackground: true,
  });

  useEffect(() => {
    if (activeTab === 'orders' && adminUser) {
      refetchOrders();
    }
  }, [activeTab, adminUser, refetchOrders]);

  const { data: users = [] } = useQuery<User[]>({
    queryKey: ['admin', 'users', searchQuery],
    queryFn: async () => {
      const url = searchQuery ? `/api/admin/users?search=${encodeURIComponent(searchQuery)}` : '/api/admin/users';
      const response = await fetch(url);
      return response.json();
    },
    enabled: !!adminUser,
  });

  const logoutMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch('/api/admin/logout', { method: 'POST' });
      return response.json();
    },
    onSuccess: () => setLocation('/toov-admin/login'),
  });

  const deleteProductMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await fetch(`/api/admin/products/${id}`, { method: 'DELETE' });
      return response.json();
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'products'] }),
  });

  const archiveProductsMutation = useMutation({
    mutationFn: async ({ productIds, archived }: { productIds: string[]; archived: boolean }) => {
      const response = await fetch('/api/admin/products/archive', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productIds, archived }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Ürün durumu güncellenemedi');
      return result as { success: boolean; updatedCount: number };
    },
    onSuccess: (result, variables) => {
      setSelectedProductIds([]);
      queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
      queryClient.invalidateQueries({ queryKey: ['admin-inventory'] });
      queryClient.invalidateQueries({ queryKey: ['admin-low-stock'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'stats'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['/api/products'] });
      toast({
        title: variables.archived ? 'Ürünler arşivlendi' : 'Ürünler geri yüklendi',
        description: `${result.updatedCount} ürün güncellendi.`,
      });
    },
    onError: (error: Error) => {
      toast({ title: 'İşlem başarısız', description: error.message, variant: 'destructive' });
    },
  });

  const deleteCategoryMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await fetch(`/api/admin/categories/${id}`, { method: 'DELETE' });
      return response.json();
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'categories'] }),
  });

  const deleteUserMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await fetch(`/api/admin/users/${id}`, { method: 'DELETE' });
      return response.json();
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'users'] }),
  });

  const updateOrderStatusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const response = await fetch(`/api/admin/orders/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'orders'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'stats'] });
    },
  });

  const saveProductMutation = useMutation({
    mutationFn: async (product: Partial<Product>) => {
      const method = product.id ? 'PATCH' : 'POST';
      const url = product.id ? `/api/admin/products/${product.id}` : '/api/admin/products';
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(product),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Ürün kaydedilemedi');
      return result;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
      queryClient.invalidateQueries({ queryKey: ['admin-inventory'] });
      queryClient.invalidateQueries({ queryKey: ['admin-low-stock'] });
      setShowProductModal(false);
      setEditingProduct(null);
    },
    onError: (error: Error) => {
      alert(error.message);
    },
  });

  const saveCategoryMutation = useMutation({
    mutationFn: async (category: Partial<Category>) => {
      const method = category.id ? 'PATCH' : 'POST';
      const url = category.id ? `/api/admin/categories/${category.id}` : '/api/admin/categories';
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(category),
      });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'categories'] });
      setShowCategoryModal(false);
      setEditingCategory(null);
    },
  });

  useEffect(() => {
    if (!userLoading && !adminUser) {
      setLocation('/toov-admin/login');
    }
  }, [adminUser, userLoading, setLocation]);

  const trendyolDashboard = useTrendyolDashboard();
  const trendyolStatuses = useMemo(() => trendyolStatusByProduct(trendyolDashboard.data), [trendyolDashboard.data]);

  if (userLoading) {
    return (
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center">
        <div className="text-lg text-white">Yükleniyor...</div>
      </div>
    );
  }

  if (!adminUser) return null;

  const sidebarCategories = [
    {
      title: 'Genel',
      items: [
        { id: 'dashboard' as TabType, icon: LayoutDashboard, label: 'Dashboard' },
        { id: 'analytics' as TabType, icon: BarChart3, label: 'Analitik' },
      ]
    },
    {
      title: 'Ürün Yönetimi',
      items: [
        { id: 'products' as TabType, icon: Package, label: 'Ürünler' },
        { id: 'categories' as TabType, icon: Grid3x3, label: 'Kategoriler' },
        { id: 'size-charts' as TabType, icon: Ruler, label: 'Beden Tabloları' },
        { id: 'inventory' as TabType, icon: Warehouse, label: 'Stok Yönetimi' },
      ]
    },
    {
      title: 'Satış & Siparişler',
      items: [
        { id: 'orders' as TabType, icon: ShoppingCart, label: 'Siparişler' },
        { id: 'dealers' as TabType, icon: Building2, label: 'Bayiler' },
        { id: 'quotes' as TabType, icon: ClipboardList, label: 'Teklifler' },
      ]
    },
    {
      title: 'Pazarlama',
      items: [
        { id: 'marketing' as TabType, icon: Megaphone, label: 'Kampanyalar' },
        { id: 'influencers' as TabType, icon: UserCircle, label: 'Influencer' },
        { id: 'abandoned-carts' as TabType, icon: ShoppingBag, label: 'Terk Edilen Sepetler' },
      ]
    },
    {
      title: 'Müşteriler',
      items: [
        { id: 'users' as TabType, icon: Users, label: 'Kullanıcılar' },
      ]
    },
    {
      title: 'AI Araçları',
      items: [
        { id: 'ai-descriptions' as TabType, icon: Wand2, label: 'AI Açıklamalar' },
        { id: 'ai-chatbot' as TabType, icon: Bot, label: 'AI Chatbot' },
      ]
    },
    {
      title: 'Sistem',
      items: [
        { id: 'woocommerce' as TabType, icon: Link2, label: 'WooCommerce' },
        { id: 'trendyol' as TabType, icon: Globe, label: 'Trendyol' },
        { id: 'menu' as TabType, icon: Menu, label: 'Menü Yönetimi' },
        { id: 'settings' as TabType, icon: Settings, label: 'Ayarlar' },
        { id: 'database' as TabType, icon: Database, label: 'Veritabanı' },
      ]
    },
  ];
  
  const allSidebarItems = sidebarCategories.flatMap(cat => cat.items);

  const productList = products.filter(product => !!product.isArchived === (productListTab === 'archived'));
  const filteredProducts = productList.filter(product => {
    const variantSkus = allVariants
      .filter((variant: any) => variant.productId === product.id)
      .map((variant: any) => variant.sku || variant.variantSku || '');
    return matchesAdminProductSearch(searchQuery, product, variantSkus);
  });
  const activeProductCount = products.filter(product => !product.isArchived).length;
  const archivedProductCount = products.filter(product => !!product.isArchived).length;
  const selectableFilteredProducts = filteredProducts.slice(0, 1000);
  const allFilteredProductsSelected = filteredProducts.length > 0 &&
    selectableFilteredProducts.every(product => selectedProductIds.includes(product.id));

  const requestProductArchiveChange = (productIds: string[], archived: boolean) => {
    if (productIds.length === 0) return;
    const confirmation = archived
      ? 'Seçili ürünleri arşivlemek üzeresiniz. Bu işlem tüm varyantların stok miktarını sıfırlar. Ürünlerin mağazadaki görünürlüğü değişmez. Devam etmek istiyor musunuz?'
      : 'Seçili ürünleri arşivden geri yüklemek üzeresiniz. Stok miktarları sıfır olarak kalır. Satışa hazır hale getirmek için her varyanta yeni stok miktarını manuel olarak girmeniz gerekir. Devam etmek istiyor musunuz?';
    if (window.confirm(confirmation)) archiveProductsMutation.mutate({ productIds, archived });
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'bg-emerald-500/20 text-emerald-400';
      case 'processing': return 'bg-blue-500/20 text-blue-400';
      case 'shipped': return 'bg-purple-500/20 text-purple-400';
      case 'cancelled': return 'bg-red-500/20 text-red-400';
      default: return 'bg-yellow-500/20 text-yellow-400';
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'completed': return 'Tamamlandı';
      case 'processing': return 'İşleniyor';
      case 'shipped': return 'Kargoda';
      case 'cancelled': return 'İptal';
      default: return 'Beklemede';
    }
  };

  const handleTabChange = (tabId: TabType) => {
    setActiveTab(tabId);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-zinc-950 flex">
      {/* Mobile Menu Overlay */}
      {mobileMenuOpen && (
        <div 
          className="fixed inset-0 bg-black/60 z-40 md:hidden" 
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar - Hidden on mobile, shown as overlay when mobileMenuOpen */}
      <aside className={`
        fixed inset-y-0 left-0 z-50 w-72 bg-zinc-900 border-r border-zinc-800 flex flex-col transform transition-transform duration-300 ease-in-out
        md:relative md:translate-x-0 md:w-64
        ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}
      `}>
        <div className="p-4 md:p-6 border-b border-zinc-800 flex items-center justify-between">
          <div>
            <img 
              src="https://toov.com.tr/assets/toov_logo-DODYNPrj.png" 
              alt="TOOV" 
              className="h-7 md:h-8 mb-1"
            />
            <p className="text-xs text-zinc-500">Admin Panel</p>
          </div>
          <button 
            onClick={() => setMobileMenuOpen(false)}
            className="p-2 hover:bg-zinc-800 rounded-lg md:hidden"
          >
            <X className="w-5 h-5 text-zinc-400" />
          </button>
        </div>
        
        <nav className="flex-1 p-3 overflow-y-auto">
          {sidebarCategories.map((category, catIndex) => (
            <div key={category.title} className={catIndex > 0 ? 'mt-4' : ''}>
              <p className="px-3 py-2 text-[10px] font-semibold text-zinc-500 uppercase tracking-wider">
                {category.title}
              </p>
              {category.items.map((item) => {
                const pendingBadge = item.id === 'orders' ? orders.filter(o => o.status === 'pending' || o.status === 'confirmed').length : 0;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleTabChange(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg mb-0.5 transition-colors ${
                      activeTab === item.id
                        ? 'bg-white text-black'
                        : 'text-zinc-400 hover:bg-zinc-800 hover:text-white'
                    }`}
                    data-testid={`tab-${item.id}`}
                  >
                    <item.icon className="w-4 h-4 shrink-0" />
                    <span className="text-sm font-medium flex-1 text-left">{item.label}</span>
                    {pendingBadge > 0 && (
                      <span className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold leading-none ${
                        activeTab === item.id
                          ? 'bg-orange-500 text-white'
                          : 'bg-orange-500 text-white animate-pulse'
                      }`}>
                        {pendingBadge > 99 ? '99+' : pendingBadge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="p-4 border-t border-zinc-800">
          <div className="flex items-center gap-3 mb-4 px-2">
            <div className="w-10 h-10 rounded-full bg-zinc-700 flex items-center justify-center text-white font-bold">
              {adminUser.username?.charAt(0).toUpperCase()}
            </div>
            <div>
              <p className="text-sm font-medium text-white">{adminUser.username}</p>
              <p className="text-xs text-zinc-500">Yönetici</p>
            </div>
          </div>
          <button
            onClick={() => logoutMutation.mutate()}
            className="w-full flex items-center justify-center gap-2 px-4 py-2 text-sm text-zinc-400 hover:text-white hover:bg-zinc-800 rounded-lg transition-colors"
            data-testid="button-logout"
          >
            <LogOut className="w-4 h-4" />
            Çıkış Yap
          </button>
        </div>
      </aside>

      <main className="flex-1 overflow-auto w-full">
        {/* Mobile Header */}
        <header className="bg-zinc-900/50 border-b border-zinc-800 px-4 py-4 md:px-8 md:py-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <button 
              onClick={() => setMobileMenuOpen(true)}
              className="p-2 hover:bg-zinc-800 rounded-lg md:hidden"
            >
              <Menu className="w-6 h-6 text-white" />
            </button>
            <h2 className="text-lg md:text-2xl font-semibold text-white">
              {allSidebarItems.find(i => i.id === activeTab)?.label}
            </h2>
          </div>
          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 px-4 py-2 bg-pink-600 hover:bg-pink-700 text-white text-sm font-medium rounded-lg transition-colors"
            data-testid="button-view-site"
          >
            <ExternalLink className="w-4 h-4" />
            <span className="hidden sm:inline">Siteyi Görüntüle</span>
          </a>
        </header>

        <div className="p-4 md:p-8">
          {activeTab === 'dashboard' && (
            <div className="space-y-8">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6">
                  <div className="flex items-center justify-between mb-4">
                    <Package className="w-8 h-8 text-blue-400" />
                    <span className="text-xs text-zinc-500">Toplam</span>
                  </div>
                  <p className="text-3xl font-bold text-white">{stats?.totalProducts || 0}</p>
                  <p className="text-sm text-zinc-400 mt-1">Ürün</p>
                </div>
                
                <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6">
                  <div className="flex items-center justify-between mb-4">
                    <ShoppingCart className="w-8 h-8 text-emerald-400" />
                    <span className="text-xs text-zinc-500">Toplam</span>
                  </div>
                  <p className="text-3xl font-bold text-white">{stats?.totalOrders || 0}</p>
                  <p className="text-sm text-zinc-400 mt-1">Sipariş</p>
                </div>
                
                <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6">
                  <div className="flex items-center justify-between mb-4">
                    <Users className="w-8 h-8 text-purple-400" />
                    <span className="text-xs text-zinc-500">Toplam</span>
                  </div>
                  <p className="text-3xl font-bold text-white">{stats?.totalUsers || 0}</p>
                  <p className="text-sm text-zinc-400 mt-1">Kullanıcı</p>
                </div>
                
                <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6">
                  <div className="flex items-center justify-between mb-4">
                    <DollarSign className="w-8 h-8 text-yellow-400" />
                    <span className="text-xs text-zinc-500">Toplam</span>
                  </div>
                  <p className="text-3xl font-bold text-white">{(stats?.totalRevenue || 0).toLocaleString('tr-TR')}₺</p>
                  <p className="text-sm text-zinc-400 mt-1">Gelir</p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6">
                  <div className="flex items-center justify-between mb-6">
                    <h3 className="text-lg font-semibold text-white">Son Siparişler</h3>
                    <button
                      onClick={() => setActiveTab('orders')}
                      className="text-sm text-zinc-400 hover:text-white flex items-center gap-1"
                    >
                      Tümü <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="space-y-4">
                    {orders.slice(0, 5).map((order) => (
                      <div key={order.id} className="flex items-center justify-between p-3 bg-zinc-800/50 rounded-lg">
                        <div>
                          <p className="font-medium text-white">{order.orderNumber}</p>
                          <p className="text-sm text-zinc-400">{order.customerName}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-semibold text-white">{order.total}₺</p>
                          <span className={`text-xs px-2 py-0.5 rounded ${getStatusColor(order.status)}`}>
                            {getStatusLabel(order.status)}
                          </span>
                        </div>
                      </div>
                    ))}
                    {orders.length === 0 && (
                      <p className="text-center text-zinc-500 py-8">Henüz sipariş yok</p>
                    )}
                  </div>
                </div>

                <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6">
                  <div className="flex items-center justify-between mb-6">
                    <h3 className="text-lg font-semibold text-white">Hızlı İstatistikler</h3>
                  </div>
                  <div className="space-y-4">
                    <div className="flex items-center justify-between p-4 bg-zinc-800/50 rounded-lg">
                      <div className="flex items-center gap-3">
                        <Clock className="w-5 h-5 text-yellow-400" />
                        <span className="text-zinc-300">Bekleyen Siparişler</span>
                      </div>
                      <span className="text-2xl font-bold text-white">{stats?.pendingOrders || 0}</span>
                    </div>
                    <div className="flex items-center justify-between p-4 bg-zinc-800/50 rounded-lg">
                      <div className="flex items-center gap-3">
                        <Grid3x3 className="w-5 h-5 text-blue-400" />
                        <span className="text-zinc-300">Kategoriler</span>
                      </div>
                      <span className="text-2xl font-bold text-white">{stats?.totalCategories || 0}</span>
                    </div>
                    <div className="flex items-center justify-between p-4 bg-zinc-800/50 rounded-lg">
                      <div className="flex items-center gap-3">
                        <TrendingUp className="w-5 h-5 text-emerald-400" />
                        <span className="text-zinc-300">Aktif Ürünler</span>
                      </div>
                      <span className="text-2xl font-bold text-white">{products.filter(p => p.isActive).length}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'products' && (
            <div className="min-w-0">
              <div className="mb-5 flex flex-wrap gap-2 border-b border-zinc-800" role="tablist" aria-label="Ürün listesi">
                <button
                  type="button"
                  role="tab"
                  aria-selected={productListTab === 'active'}
                  onClick={() => { setProductListTab('active'); setSelectedProductIds([]); }}
                  className={`border-b-2 px-4 py-3 text-sm font-medium transition-colors ${productListTab === 'active' ? 'border-white text-white' : 'border-transparent text-zinc-400 hover:text-white'}`}
                >
                  Ürünler ({activeProductCount})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={productListTab === 'archived'}
                  onClick={() => { setProductListTab('archived'); setSelectedProductIds([]); }}
                  className={`border-b-2 px-4 py-3 text-sm font-medium transition-colors ${productListTab === 'archived' ? 'border-white text-white' : 'border-transparent text-zinc-400 hover:text-white'}`}
                >
                  Arşiv ({archivedProductCount})
                </button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
                <div className="relative w-full sm:w-auto">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-zinc-400" />
                  <input
                    type="text"
                    placeholder="Ürün, ürün SKU veya varyant SKU ara..."
                    value={searchQuery}
                    onChange={(e) => { setSearchQuery(e.target.value); setSelectedProductIds([]); }}
                    className="w-full sm:w-72 pl-10 pr-4 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-white placeholder:text-zinc-500 focus:outline-none focus:border-zinc-500"
                    data-testid="input-search-products"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {selectedProductIds.length > 0 && productListTab === 'active' && <TrendyolBulkSend productIds={selectedProductIds} onDone={() => setSelectedProductIds([])} />}
                  {selectedProductIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => requestProductArchiveChange(selectedProductIds, productListTab !== 'archived')}
                      disabled={archiveProductsMutation.isPending}
                      className={`flex items-center gap-2 rounded-lg px-4 py-2 font-medium transition-colors disabled:opacity-50 ${productListTab === 'archived' ? 'bg-emerald-700 text-white hover:bg-emerald-600' : 'bg-amber-600 text-white hover:bg-amber-500'}`}
                    >
                      {productListTab === 'archived' ? <RotateCcw className="h-4 w-4" /> : <Package className="h-4 w-4" />}
                      {productListTab === 'archived' ? 'Seçilenleri Geri Yükle' : 'Seçilenleri Arşivle'} ({selectedProductIds.length})
                    </button>
                  )}
                  <button
                    onClick={() => setShowBulkSkuCheck(true)}
                    className="flex items-center gap-2 px-4 py-2 bg-zinc-800 text-white rounded-lg font-medium hover:bg-zinc-700 transition-colors border border-zinc-700"
                    data-testid="button-bulk-sku-check"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Toplu stok kodu kontrolü
                  </button>
                  <button
                    onClick={async () => {
                      try {
                        const res = await fetch('/api/admin/inventory/fix-variants', {
                          method: 'POST',
                          credentials: 'include',
                        });
                        const data = await res.json();
                        if (data.success) {
                          alert(data.message);
                          queryClient.invalidateQueries({ queryKey: ['admin-inventory'] });
                        } else {
                          alert('Hata: ' + (data.error || 'Bilinmeyen hata'));
                        }
                      } catch (error) {
                        alert('Senkronizasyon başarısız');
                      }
                    }}
                    className="flex items-center gap-2 px-4 py-2 bg-purple-600 text-white rounded-lg font-medium hover:bg-purple-500 transition-colors"
                    data-testid="button-sync-all-variants"
                  >
                    <RefreshCw className="w-4 h-4" />
                    Bedenleri Senkronize Et
                  </button>
                  <button
                    onClick={() => setShowBulkBadgeModal(true)}
                    className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-orange-600 to-red-600 text-white rounded-lg font-medium hover:from-orange-500 hover:to-red-500 transition-colors"
                    data-testid="button-bulk-badge"
                  >
                    <Tag className="w-4 h-4" />
                    Toplu Etiket
                  </button>
                  <button
                    onClick={() => setShowBulkPriceModal(true)}
                    className="flex items-center gap-2 px-4 py-2 bg-zinc-800 text-white rounded-lg font-medium hover:bg-zinc-700 transition-colors border border-zinc-700"
                    data-testid="button-bulk-price"
                  >
                    <Edit className="w-4 h-4" />
                    Toplu Düzen
                  </button>
                  <button
                    onClick={() => setShowBulkAIModal(true)}
                    className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-lg font-medium hover:from-purple-500 hover:to-pink-500 transition-colors"
                    data-testid="button-bulk-ai"
                  >
                    <Sparkles className="w-4 h-4" />
                    Toplu AI Açıklama
                  </button>
                  {productListTab === 'active' && (
                    <button
                      onClick={() => { setEditingProduct(null); setShowProductModal(true); }}
                      className="flex items-center gap-2 px-4 py-2 bg-white text-black rounded-lg font-medium hover:bg-zinc-200 transition-colors"
                      data-testid="button-add-product"
                    >
                      <Plus className="w-4 h-4" />
                      Yeni Ürün
                    </button>
                  )}
                </div>
              </div>

              {filteredProducts.length > 1000 && (
                <p className="mb-3 text-xs text-zinc-500">Toplu işlem sınırı nedeniyle seçim en fazla 1000 ürünle yapılır.</p>
              )}

              {productsError ? (
                <div className="rounded-xl border border-red-500/30 bg-red-500/5 p-8 text-center">
                  <p className="text-white">Ürünler yüklenemedi.</p>
                  <button type="button" onClick={() => refetchProducts()} className="mt-3 rounded-lg border border-zinc-700 px-4 py-2 text-sm text-zinc-200 hover:bg-zinc-800">Yeniden Dene</button>
                </div>
              ) : (
              <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                <table className="w-full min-w-[760px]">
                  <thead className="bg-zinc-800/50">
                    <tr>
                      <th className="px-4 py-4 text-left">
                        <input
                          type="checkbox"
                          aria-label={allFilteredProductsSelected ? 'Filtrelenmiş ürünlerin seçimini kaldır' : 'Filtrelenmiş ürünleri seç, en fazla 1000 ürün'}
                          checked={allFilteredProductsSelected}
                          onChange={(event) => setSelectedProductIds(event.target.checked
                            ? selectableFilteredProducts.map(product => product.id)
                            : selectedProductIds.filter(id => !filteredProducts.some(product => product.id === id)))}
                          className="h-4 w-4 rounded border-zinc-600 bg-zinc-800 accent-white"
                        />
                      </th>
                      <th className="text-left px-6 py-4 text-sm font-medium text-zinc-400">Ürün</th>
                      <th className="text-left px-6 py-4 text-sm font-medium text-zinc-400">Kategori</th>
                      <th className="text-left px-6 py-4 text-sm font-medium text-zinc-400">Fiyat</th>
                      <th className="text-left px-6 py-4 text-sm font-medium text-zinc-400">Durum</th>
                      <th className="text-right px-6 py-4 text-sm font-medium text-zinc-400">İşlemler</th>
                    </tr>
                  </thead>
                  <tbody>
                    {productsLoading ? (
                      Array.from({ length: 4 }, (_, index) => (
                        <tr key={`product-skeleton-${index}`} className="border-t border-zinc-800 animate-pulse">
                          <td colSpan={6} className="px-6 py-5"><div className="h-4 w-2/3 rounded bg-zinc-800" /></td>
                        </tr>
                      ))
                    ) : filteredProducts.map((product) => (
                      <tr key={product.id} className="border-t border-zinc-800 hover:bg-zinc-800/30" data-testid={`row-product-${product.id}`}>
                        <td className="px-4 py-4">
                          <input
                            type="checkbox"
                            aria-label={`${product.name} ürününü seç`}
                            checked={selectedProductIds.includes(product.id)}
                            onChange={(event) => {
                              if (event.target.checked && selectedProductIds.length >= 1000) {
                                toast({ title: 'Seçim sınırı', description: 'Tek seferde en fazla 1000 ürün seçebilirsiniz.', variant: 'destructive' });
                                return;
                              }
                              setSelectedProductIds(current => event.target.checked
                                ? [...current, product.id]
                                : current.filter(id => id !== product.id));
                            }}
                            className="h-4 w-4 rounded border-zinc-600 bg-zinc-800 accent-white"
                          />
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            {product.images?.[0] && (
                              <img src={product.images[0]} alt={product.name} className="w-12 h-12 object-cover rounded-lg" />
                            )}
                            <div>
                              <p className="font-medium text-white">{product.name}</p>
                              <div className="flex flex-wrap items-center gap-2 text-sm text-zinc-500">
                                {product.sku && <span className="text-purple-400 font-mono">{product.sku}</span>}
                                {product.isArchived && <span className="rounded bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-300">Arşivde</span>}
                                <TrendyolBadge status={trendyolStatuses.get(product.id)} />
                                {product.sku && (
                                  <button
                                    type="button"
                                    onClick={() => setSkuCheckProductId(product.id)}
                                    className="rounded border border-purple-400/30 px-2 py-0.5 text-xs text-purple-300 hover:bg-purple-400/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
                                    aria-label={`${product.name} stok kodlarını kontrol et`}
                                    data-testid={`button-check-sku-${product.id}`}
                                  >
                                    Kontrol et
                                  </button>
                                )}
                                <span>{product.slug}</span>
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4 text-zinc-400">
                          <div className="flex flex-wrap gap-1">
                            {(product.categoryIds && product.categoryIds.length > 0
                              ? product.categoryIds.map(catId => categories.find(c => c.id === catId)?.name).filter(Boolean)
                              : [categories.find(c => c.id === product.categoryId)?.name]
                            ).filter(Boolean).map((name, idx) => (
                              <span key={idx} className="px-2 py-0.5 bg-zinc-800 rounded text-xs">{name}</span>
                            ))}
                            {!product.categoryId && (!product.categoryIds || product.categoryIds.length === 0) && '-'}
                          </div>
                        </td>
                        <td className="px-6 py-4 text-white font-medium">{product.basePrice}₺</td>
                        <td className="px-6 py-4">
                          <div className="flex gap-2">
                            {(() => {
                              const productVariants = allVariants.filter((v: any) => v.productId === product.id);
                              const totalStock = productVariants.reduce((sum: number, v: any) => sum + (v.stock || 0), 0);
                              if (totalStock === 0 && productVariants.length > 0) {
                                return <span className="px-2 py-1 rounded text-xs bg-orange-500/20 text-orange-400">Stokta Yok</span>;
                              } else if (!product.isActive) {
                                return <span className="px-2 py-1 rounded text-xs bg-red-500/20 text-red-400">Pasif</span>;
                              } else {
                                return <span className="px-2 py-1 rounded text-xs bg-emerald-500/20 text-emerald-400">Aktif</span>;
                              }
                            })()}
                            {product.isFeatured && (
                              <span className="px-2 py-1 rounded text-xs bg-blue-500/20 text-blue-400">Öne Çıkan</span>
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex justify-end gap-2">
                            {!product.isArchived && <button
                              onClick={() => { setEditingProduct(product); setShowProductModal(true); }}
                              className="p-2 hover:bg-zinc-700 rounded-lg transition-colors text-zinc-400 hover:text-white"
                              title="Düzenle"
                              data-testid={`button-edit-product-${product.id}`}
                            >
                              <Edit className="w-4 h-4" />
                            </button>}
                            <button
                              onClick={() => {
                                const duplicatedProduct = {
                                  ...product,
                                  id: undefined,
                                  isArchived: false,
                                  name: `${product.name} (Kopya)`,
                                  slug: '',
                                  sku: product.sku ? `${product.sku}-KOPYA` : undefined,
                                };
                                setEditingProduct(duplicatedProduct as any);
                                setShowProductModal(true);
                              }}
                              className="p-2 hover:bg-zinc-700 rounded-lg transition-colors text-zinc-400 hover:text-white"
                              title="Kopyala"
                              data-testid={`button-copy-product-${product.id}`}
                            >
                              <Copy className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => requestProductArchiveChange([product.id], !product.isArchived)}
                              disabled={archiveProductsMutation.isPending}
                              className={`p-2 rounded-lg transition-colors text-zinc-400 disabled:opacity-50 ${product.isArchived ? 'hover:bg-emerald-500/20 hover:text-emerald-400' : 'hover:bg-amber-500/20 hover:text-amber-300'}`}
                              title={product.isArchived ? 'Arşivden geri yükle' : 'Arşivle'}
                              aria-label={`${product.name} ürününü ${product.isArchived ? 'arşivden geri yükle' : 'arşivle'}`}
                            >
                              {product.isArchived ? <RotateCcw className="w-4 h-4" /> : <Package className="w-4 h-4" />}
                            </button>
                            <button
                              onClick={() => { if (confirm('Bu ürünü silmek istediğinize emin misiniz?')) deleteProductMutation.mutate(product.id); }}
                              className="p-2 hover:bg-red-500/20 rounded-lg transition-colors text-zinc-400 hover:text-red-400"
                              title="Sil"
                              data-testid={`button-delete-product-${product.id}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {!productsLoading && filteredProducts.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-6 py-12 text-center text-zinc-500">
                          {productListTab === 'archived' ? 'Arşivde ürün bulunamadı' : 'Ürün bulunamadı'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
                </div>
              </div>
              )}
            </div>
          )}

          {activeTab === 'categories' && (
            <div>
              <div className="flex justify-end mb-6">
                <button
                  onClick={() => { setEditingCategory(null); setShowCategoryModal(true); }}
                  className="flex items-center gap-2 px-4 py-2 bg-white text-black rounded-lg font-medium hover:bg-zinc-200 transition-colors"
                  data-testid="button-add-category"
                >
                  <Plus className="w-4 h-4" />
                  Yeni Kategori
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {categories.map((category) => (
                  <div key={category.id} className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden group" data-testid={`card-category-${category.id}`}>
                    {category.image && (
                      <div className="aspect-video relative overflow-hidden">
                        <img src={category.image} alt={category.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                      </div>
                    )}
                    <div className="p-6">
                      <h3 className="font-semibold text-lg text-white mb-2">{category.name}</h3>
                      <p className="text-sm text-zinc-500 mb-4">Slug: {category.slug}</p>
                      <div className="flex gap-2">
                        <button
                          onClick={() => { setEditingCategory(category); setShowCategoryModal(true); }}
                          className="flex-1 py-2 text-sm text-center bg-zinc-800 hover:bg-zinc-700 rounded-lg transition-colors text-white"
                          data-testid={`button-edit-category-${category.id}`}
                        >
                          Düzenle
                        </button>
                        <button
                          onClick={() => { if (confirm('Bu kategoriyi silmek istediğinize emin misiniz?')) deleteCategoryMutation.mutate(category.id); }}
                          className="p-2 bg-zinc-800 hover:bg-red-500/20 rounded-lg transition-colors text-zinc-400 hover:text-red-400"
                          data-testid={`button-delete-category-${category.id}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
                {categories.length === 0 && (
                  <div className="col-span-full text-center text-zinc-500 py-12">
                    Henüz kategori eklenmemiş
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'orders' && (
            <OrdersPanel />
          )}

          {activeTab === 'users' && (
            <div>
              <div className="flex items-center justify-between mb-6">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-zinc-400" />
                  <input
                    type="text"
                    placeholder="Kullanıcı ara..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-10 pr-4 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-white placeholder:text-zinc-500 focus:outline-none focus:border-zinc-500 w-64"
                    data-testid="input-search-users"
                  />
                </div>
              </div>

              <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
                <table className="w-full">
                  <thead className="bg-zinc-800/50">
                    <tr>
                      <th className="text-left px-6 py-4 text-sm font-medium text-zinc-400">Kullanıcı</th>
                      <th className="text-left px-6 py-4 text-sm font-medium text-zinc-400">E-posta</th>
                      <th className="text-left px-6 py-4 text-sm font-medium text-zinc-400">Telefon</th>
                      <th className="text-left px-6 py-4 text-sm font-medium text-zinc-400">Kayıt Tarihi</th>
                      <th className="text-right px-6 py-4 text-sm font-medium text-zinc-400">İşlemler</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((user) => (
                      <tr key={user.id} className="border-t border-zinc-800 hover:bg-zinc-800/30" data-testid={`row-user-${user.id}`}>
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-zinc-700 flex items-center justify-center text-white font-bold">
                              {user.firstName?.charAt(0) || user.email.charAt(0).toUpperCase()}
                            </div>
                            <span className="font-medium text-white">
                              {user.firstName} {user.lastName}
                            </span>
                          </div>
                        </td>
                        <td className="px-6 py-4 text-zinc-400">{user.email}</td>
                        <td className="px-6 py-4 text-zinc-400">{user.phone || '-'}</td>
                        <td className="px-6 py-4 text-sm text-zinc-400">
                          {new Date(user.createdAt).toLocaleDateString('tr-TR')}
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex justify-end gap-2">
                            <button
                              onClick={() => setViewingUser(user)}
                              className="p-2 hover:bg-zinc-700 rounded-lg transition-colors text-zinc-400 hover:text-white"
                              data-testid={`button-view-user-${user.id}`}
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => { if (confirm('Bu kullanıcıyı silmek istediğinize emin misiniz?')) deleteUserMutation.mutate(user.id); }}
                              className="p-2 hover:bg-red-500/20 rounded-lg transition-colors text-zinc-400 hover:text-red-400"
                              data-testid={`button-delete-user-${user.id}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {users.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-6 py-12 text-center text-zinc-500">
                          Kullanıcı bulunamadı
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'woocommerce' && (
            <WooCommercePanel />
          )}
          {activeTab === 'trendyol' && <TrendyolPanel />}

          {activeTab === 'analytics' && (
            <AnalyticsPanel />
          )}

          {activeTab === 'inventory' && (
            <InventoryPanel />
          )}

          {activeTab === 'marketing' && (
            <MarketingPanel />
          )}

          {activeTab === 'influencers' && (
            <InfluencerPanel />
          )}

          {activeTab === 'abandoned-carts' && (
            <AbandonedCartsPanel />
          )}

          {activeTab === 'dealers' && (
            <DealersPanel />
          )}

          {activeTab === 'quotes' && (
            <QuotesPanel />
          )}
          
          {activeTab === 'settings' && (
            <SettingsPanel />
          )}
          
          {activeTab === 'database' && (
            <DatabasePanel />
          )}
          
          {activeTab === 'ai-descriptions' && (
            <AIDescriptionsPanel products={products} categories={categories} />
          )}
          
          {activeTab === 'ai-chatbot' && (
            <AIChatbotPanel />
          )}
          
          {activeTab === 'size-charts' && (
            <SizeChartsPanel categories={categories} />
          )}
          
          {activeTab === 'menu' && (
            <MenuManagementPanel categories={categories} />
          )}
        </div>
      </main>

      {showBulkSkuCheck && (
        <BulkVariantSkuCheckDialog
          onClose={() => setShowBulkSkuCheck(false)}
          onUpdated={() => {
            queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
            queryClient.invalidateQueries({ queryKey: ['admin-inventory'] });
            queryClient.invalidateQueries({ queryKey: ['admin-low-stock'] });
          }}
        />
      )}

      {skuCheckProductId && (
        <VariantSkuCheckDialog
          productId={skuCheckProductId}
          onClose={() => setSkuCheckProductId(null)}
          onUpdated={() => {
            queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
            queryClient.invalidateQueries({ queryKey: ['admin-inventory'] });
            queryClient.invalidateQueries({ queryKey: ['admin-low-stock'] });
          }}
        />
      )}

      {showProductModal && (
        <ProductModal
          product={editingProduct}
          categories={categories}
          onClose={() => { setShowProductModal(false); setEditingProduct(null); }}
          onSave={(product) => saveProductMutation.mutate(product)}
          isSaving={saveProductMutation.isPending}
        />
      )}

      {showCategoryModal && (
        <CategoryModal
          category={editingCategory}
          onClose={() => { setShowCategoryModal(false); setEditingCategory(null); }}
          onSave={(category) => saveCategoryMutation.mutate(category)}
          isSaving={saveCategoryMutation.isPending}
        />
      )}

      {viewingOrder && (
        <OrderDetailModal
          order={viewingOrder}
          onClose={() => setViewingOrder(null)}
        />
      )}

      {viewingUser && (
        <UserDetailModal
          user={viewingUser}
          onClose={() => setViewingUser(null)}
        />
      )}

      {showBulkPriceModal && (
        <BulkPriceModal
          categories={categories}
          products={products}
          onClose={() => setShowBulkPriceModal(false)}
          onSuccess={() => {
            setShowBulkPriceModal(false);
            queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
          }}
        />
      )}

      {showBulkBadgeModal && (
        <BulkBadgeModal
          products={products}
          categories={categories}
          onClose={() => setShowBulkBadgeModal(false)}
          onSuccess={() => {
            setShowBulkBadgeModal(false);
            queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
          }}
        />
      )}

      {showBulkAIModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-xl font-bold text-white flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-purple-400" />
                Toplu AI Açıklama
              </h3>
              <button 
                onClick={() => {
                  if (!bulkAIProgress.running) {
                    setShowBulkAIModal(false);
                    setBulkAIProgress({running: false, done: false, message: ''});
                  }
                }} 
                className="p-2 hover:bg-zinc-800 rounded-lg text-zinc-400 hover:text-white"
                disabled={bulkAIProgress.running}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {!bulkAIProgress.running && !bulkAIProgress.done ? (
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-zinc-400 mb-2">Açıklama Stili</label>
                  <select
                    value={bulkAIStyle}
                    onChange={(e) => setBulkAIStyle(e.target.value)}
                    className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-lg text-white"
                    data-testid="select-bulk-ai-style"
                  >
                    <option value="professional">Profesyonel - Kurumsal ve güvenilir ton</option>
                    <option value="energetic">Enerjik - Dinamik ve motive edici</option>
                    <option value="minimal">Minimal - Kısa ve öz</option>
                    <option value="luxury">Lüks - Premium ve sofistike</option>
                    <option value="sporty">Sportif - Atletik ve performans odaklı</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-zinc-400 mb-2">Kategori Filtresi (Opsiyonel)</label>
                  <select
                    value={bulkAICategory}
                    onChange={(e) => setBulkAICategory(e.target.value)}
                    className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-lg text-white"
                    data-testid="select-bulk-ai-category"
                  >
                    <option value="">Tüm Kategoriler</option>
                    {categories.map(cat => (
                      <option key={cat.id} value={cat.id}>{cat.name}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-3 bg-zinc-800/50 p-4 rounded-lg">
                  <label className="block text-sm font-medium text-zinc-400 mb-3">Hangi ürünlere uygulansın?</label>
                  <div className="space-y-2">
                    <label className="flex items-center gap-3 cursor-pointer">
                      <input
                        type="radio"
                        name="bulkAIMode"
                        checked={bulkAIOnlyEmpty && !bulkAIOverwrite}
                        onChange={() => { setBulkAIOnlyEmpty(true); setBulkAIOverwrite(false); }}
                        className="w-5 h-5 bg-zinc-700 border-zinc-600 text-purple-600 focus:ring-purple-500"
                        data-testid="radio-bulk-ai-empty-only"
                      />
                      <span className="text-zinc-300">Sadece açıklaması boş ürünler</span>
                    </label>
                    <label className="flex items-center gap-3 cursor-pointer">
                      <input
                        type="radio"
                        name="bulkAIMode"
                        checked={bulkAIOverwrite}
                        onChange={() => { setBulkAIOnlyEmpty(false); setBulkAIOverwrite(true); }}
                        className="w-5 h-5 bg-zinc-700 border-zinc-600 text-purple-600 focus:ring-purple-500"
                        data-testid="radio-bulk-ai-overwrite"
                      />
                      <span className="text-zinc-300">Tüm ürünler (mevcut açıklamalar silinir)</span>
                    </label>
                  </div>
                </div>

                <div className="bg-amber-500/10 border border-amber-500/20 rounded-lg p-4">
                  <p className="text-amber-400 text-sm">
                    ⚠️ Bu işlem, seçilen filtrelere göre tüm ürünlerin açıklamalarını AI ile oluşturacak. 
                    Her ürün için yaklaşık 2-3 saniye sürer.
                  </p>
                </div>

                <button
                  onClick={async () => {
                    setBulkAIProgress({running: true, done: false, message: 'Başlatılıyor...'});
                    try {
                      const res = await fetch('/api/admin/products/bulk-ai-description', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'include',
                        body: JSON.stringify({
                          style: bulkAIStyle,
                          categoryId: bulkAICategory || undefined,
                          onlyEmpty: bulkAIOnlyEmpty,
                          overwrite: bulkAIOverwrite,
                        }),
                      });
                      const data = await res.json();
                      if (!res.ok) {
                        setBulkAIProgress({running: false, done: true, message: data.error || 'Hata oluştu'});
                      } else {
                        setBulkAIProgress({running: false, done: true, message: data.message, results: data.results});
                        queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
                      }
                    } catch (error) {
                      setBulkAIProgress({running: false, done: true, message: 'Bağlantı hatası'});
                    }
                  }}
                  className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-lg font-medium hover:from-purple-500 hover:to-pink-500 transition-colors"
                  data-testid="button-start-bulk-ai"
                >
                  <Sparkles className="w-5 h-5" />
                  Toplu Açıklama Oluştur
                </button>
              </div>
            ) : bulkAIProgress.running ? (
              <div className="text-center py-8">
                <Loader2 className="w-12 h-12 animate-spin text-purple-400 mx-auto mb-4" />
                <p className="text-zinc-300">{bulkAIProgress.message}</p>
                <p className="text-zinc-500 text-sm mt-2">Bu işlem biraz zaman alabilir...</p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className={`p-4 rounded-lg ${bulkAIProgress.results ? 'bg-green-500/10 border border-green-500/20' : 'bg-red-500/10 border border-red-500/20'}`}>
                  <p className={bulkAIProgress.results ? 'text-green-400' : 'text-red-400'}>
                    {bulkAIProgress.message}
                  </p>
                </div>
                
                {bulkAIProgress.results && (
                  <div className="max-h-60 overflow-y-auto space-y-2">
                    {bulkAIProgress.results.map((r: any, idx: number) => (
                      <div key={idx} className={`flex items-center justify-between p-2 rounded ${r.success ? 'bg-zinc-800' : 'bg-red-900/20'}`}>
                        <span className="text-sm text-zinc-300 truncate flex-1">{r.productName}</span>
                        {r.success ? (
                          <Check className="w-4 h-4 text-green-400 flex-shrink-0" />
                        ) : (
                          <span className="text-xs text-red-400 flex-shrink-0">{r.error}</span>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <button
                  onClick={() => {
                    setShowBulkAIModal(false);
                    setBulkAIProgress({running: false, done: false, message: ''});
                  }}
                  className="w-full px-4 py-3 bg-zinc-800 text-white rounded-lg font-medium hover:bg-zinc-700 transition-colors"
                  data-testid="button-close-bulk-ai"
                >
                  Kapat
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function BulkPriceModal({ 
  categories,
  products,
  onClose, 
  onSuccess 
}: { 
  categories: Category[];
  products: any[];
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [priceAction, setPriceAction] = useState<'set' | 'increase' | 'decrease' | 'percent_increase' | 'percent_decrease'>('percent_decrease');
  const [priceValue, setPriceValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<{ success: boolean; message: string; updated?: number } | null>(null);

  const numericValue = parseFloat(priceValue) || 0;

  const affectedProducts = useMemo(() => {
    if (selectedCategory === 'all') return products;
    // Match both legacy single-category and the multi-category join field
    return products.filter(p =>
      p.categoryId === selectedCategory ||
      (Array.isArray((p as any).categoryIds) && (p as any).categoryIds.includes(selectedCategory))
    );
  }, [selectedCategory, products]);

  const calcNewPrice = (currentPriceStr: string): number => {
    const current = parseFloat(currentPriceStr);
    if (isNaN(current)) return 0;
    let newPrice: number;
    switch (priceAction) {
      case 'set': newPrice = numericValue; break;
      case 'increase': newPrice = current + numericValue; break;
      case 'decrease': newPrice = Math.max(0, current - numericValue); break;
      case 'percent_increase': newPrice = current * (1 + numericValue / 100); break;
      case 'percent_decrease': newPrice = current * (1 - numericValue / 100); break;
      default: newPrice = current;
    }
    return Math.round(newPrice * 100) / 100;
  };

  const previewSamples = useMemo(() => {
    if (!priceValue || numericValue <= 0 || affectedProducts.length === 0) return [];
    return affectedProducts.slice(0, 3).map(p => ({
      name: p.name,
      before: parseFloat(p.basePrice),
      after: calcNewPrice(p.basePrice),
    }));
  }, [affectedProducts, priceAction, priceValue]);

  const handleSubmit = async () => {
    if (!priceValue || numericValue <= 0) return;
    
    setIsLoading(true);
    setResult(null);
    
    try {
      const res = await fetch('/api/admin/products/bulk-price', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          categoryId: selectedCategory === 'all' ? null : selectedCategory,
          action: priceAction,
          value: numericValue,
        }),
      });
      
      const data = await res.json();
      
      if (!res.ok) {
        setResult({ success: false, message: data.error || 'Hata oluştu' });
      } else {
        setResult({ success: true, message: `${data.updated} ürün güncellendi`, updated: data.updated });
        setTimeout(() => {
          onSuccess();
        }, 1500);
      }
    } catch (error) {
      setResult({ success: false, message: 'Bağlantı hatası' });
    } finally {
      setIsLoading(false);
    }
  };

  const isPercent = priceAction.includes('percent');
  const isDecrease = priceAction.includes('decrease');

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl w-full max-w-lg shadow-2xl">
        <div className="p-5 border-b border-zinc-800 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-white">Toplu Fiyat Düzenleme</h3>
            <p className="text-xs text-zinc-500 mt-0.5">Seçilen ürünlere fiyat işlemi uygula</p>
          </div>
          <button onClick={onClose} className="text-zinc-400 hover:text-white p-1">
            <X className="w-5 h-5" />
          </button>
        </div>
        
        <div className="p-5 space-y-4">
          {/* Scope */}
          <div>
            <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2">Kapsam</label>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-zinc-500"
            >
              <option value="all">Tüm Ürünler ({products.length} ürün)</option>
              {categories.map((cat) => {
                const count = products.filter(p =>
                  p.categoryId === cat.id ||
                  (Array.isArray((p as any).categoryIds) && (p as any).categoryIds.includes(cat.id))
                ).length;
                return (
                  <option key={cat.id} value={cat.id}>{cat.name} ({count} ürün)</option>
                );
              })}
            </select>
          </div>

          {/* Action + Value side by side */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2">İşlem</label>
              <select
                value={priceAction}
                onChange={(e) => { setPriceAction(e.target.value as any); setPriceValue(''); }}
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-zinc-500"
              >
                <option value="percent_decrease">% İndirim uygula</option>
                <option value="percent_increase">% Zam uygula</option>
                <option value="set">Sabit fiyat belirle</option>
                <option value="increase">TL artır</option>
                <option value="decrease">TL azalt</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2">
                {isPercent ? 'Yüzde (%)' : priceAction === 'set' ? 'Yeni Fiyat (₺)' : 'Miktar (₺)'}
              </label>
              <div className="relative">
                <input
                  type="number"
                  value={priceValue}
                  onChange={(e) => setPriceValue(e.target.value)}
                  placeholder={isPercent ? '20' : priceAction === 'set' ? '999' : '50'}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg pl-3 pr-8 py-2.5 text-sm text-white focus:outline-none focus:border-zinc-500"
                  min="0"
                  max={isPercent ? '100' : undefined}
                  step={isPercent ? '1' : '0.01'}
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 text-xs pointer-events-none">
                  {isPercent ? '%' : '₺'}
                </span>
              </div>
            </div>
          </div>

          {/* Preview */}
          {previewSamples.length > 0 && (
            <div className="bg-zinc-800/60 rounded-lg overflow-hidden">
              <div className="px-3 py-2 border-b border-zinc-700/50">
                <p className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                  Önizleme — {affectedProducts.length} ürün etkilenecek
                </p>
              </div>
              <div className="divide-y divide-zinc-700/40">
                {previewSamples.map((s, i) => (
                  <div key={i} className="flex items-center justify-between px-3 py-2.5">
                    <p className="text-xs text-zinc-400 truncate flex-1 mr-3">{s.name}</p>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs text-zinc-500 line-through">₺{s.before.toFixed(2)}</span>
                      <span className="text-[10px] text-zinc-600">→</span>
                      <span className={`text-xs font-semibold ${isDecrease ? 'text-emerald-400' : priceAction === 'percent_increase' || priceAction === 'increase' ? 'text-blue-400' : 'text-white'}`}>
                        ₺{s.after.toFixed(2)}
                      </span>
                      {s.before > 0 && (
                        <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${isDecrease ? 'bg-emerald-500/10 text-emerald-500' : 'bg-blue-500/10 text-blue-400'}`}>
                          {isDecrease ? '-' : '+'}{Math.abs(((s.after - s.before) / s.before) * 100).toFixed(1)}%
                        </span>
                      )}
                    </div>
                  </div>
                ))}
                {affectedProducts.length > 3 && (
                  <div className="px-3 py-2 text-center">
                    <span className="text-xs text-zinc-600">+{affectedProducts.length - 3} ürün daha</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Warning for percent roundtrip */}
          {isPercent && priceValue && numericValue > 0 && (
            <div className="flex items-start gap-2 p-3 bg-amber-500/5 border border-amber-500/20 rounded-lg">
              <span className="text-amber-500 text-xs mt-0.5">⚠</span>
              <p className="text-xs text-amber-500/80">
                %{numericValue} indirim sonrası tekrar %{numericValue} zam uygulamak orijinal fiyata dönmez. Orijinal fiyata dönmek için {isDecrease ? `%${(numericValue / (100 - numericValue) * 100).toFixed(2)}` : `%${(numericValue / (100 + numericValue) * 100).toFixed(2)}`} ters işlem gerekir.
              </p>
            </div>
          )}
          
          {result && (
            <div className={`p-3 rounded-lg text-sm ${
              result.success 
                ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-400' 
                : 'bg-red-500/10 border border-red-500/30 text-red-400'
            }`}>
              {result.message}
            </div>
          )}
        </div>
        
        <div className="p-5 border-t border-zinc-800 flex items-center justify-between">
          <p className="text-xs text-zinc-600">
            {affectedProducts.length > 0 ? `${affectedProducts.length} ürün etkilenecek` : ''}
          </p>
          <div className="flex gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2 text-sm bg-zinc-800 text-white rounded-lg hover:bg-zinc-700 transition-colors"
            >
              İptal
            </button>
            <button
              onClick={handleSubmit}
              disabled={isLoading || !priceValue || numericValue <= 0}
              className="px-4 py-2 text-sm bg-white text-black rounded-lg hover:bg-zinc-200 transition-colors disabled:opacity-40 flex items-center gap-2"
            >
              {isLoading ? (
                <><Loader2 className="w-4 h-4 animate-spin" />Uygulanıyor...</>
              ) : (
                `${affectedProducts.length} Ürüne Uygula`
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function BulkBadgeModal({
  products,
  categories,
  onClose,
  onSuccess,
}: {
  products: any[];
  categories: Category[];
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [badgeText, setBadgeText] = useState('%20');
  const [filterMode, setFilterMode] = useState<'all' | 'category' | 'select'>('all');
  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<{ success: boolean; message: string } | null>(null);

  const filteredProducts = filterMode === 'category' && selectedCategoryId
    ? products.filter(p => p.categoryId === selectedCategoryId || p.categoryIds?.includes(selectedCategoryId))
    : products;

  const targetIds = filterMode === 'select'
    ? selectedProductIds
    : filterMode === 'category'
      ? (selectedCategoryId ? filteredProducts.map(p => p.id) : [])
      : products.map(p => p.id);

  const toggleProduct = (id: string) => {
    setSelectedProductIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const handleApply = async () => {
    if (targetIds.length === 0) return;
    setIsLoading(true);
    setResult(null);
    try {
      const res = await fetch('/api/admin/products/bulk-badge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ productIds: targetIds, badge: badgeText }),
      });
      const data = await res.json();
      if (!res.ok) {
        setResult({ success: false, message: data.error || 'Hata oluştu' });
      } else {
        setResult({ success: true, message: `${data.updated} ürüne etiket eklendi` });
        setTimeout(() => onSuccess(), 1500);
      }
    } catch {
      setResult({ success: false, message: 'Bağlantı hatası' });
    } finally {
      setIsLoading(false);
    }
  };

  const handleRemove = async () => {
    if (targetIds.length === 0) return;
    setIsLoading(true);
    setResult(null);
    try {
      const res = await fetch('/api/admin/products/bulk-badge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ productIds: targetIds, badge: '' }),
      });
      const data = await res.json();
      if (!res.ok) {
        setResult({ success: false, message: data.error || 'Hata oluştu' });
      } else {
        setResult({ success: true, message: `${data.updated} üründen etiket kaldırıldı` });
        setTimeout(() => onSuccess(), 1500);
      }
    } catch {
      setResult({ success: false, message: 'Bağlantı hatası' });
    } finally {
      setIsLoading(false);
    }
  };

  const presets = ['%10', '%15', '%20', '%25', '%30', '%40', '%50', 'KAMPANYA', 'SON FIRSAT', 'YENİ SEZON'];

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl w-full max-w-lg max-h-[90vh] overflow-hidden flex flex-col">
        <div className="p-6 border-b border-zinc-800 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-white flex items-center gap-2">
            <Tag className="w-5 h-5 text-orange-400" />
            Toplu Etiket Yönetimi
          </h3>
          <button onClick={onClose} className="text-zinc-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto flex-1">
          <div>
            <label className="block text-sm font-medium text-zinc-300 mb-2">Etiket Metni</label>
            <input
              type="text"
              value={badgeText}
              onChange={(e) => setBadgeText(e.target.value)}
              placeholder="%20"
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2 text-white"
              data-testid="input-badge-text"
            />
            <div className="flex flex-wrap gap-2 mt-3">
              {presets.map((preset) => (
                <button
                  key={preset}
                  onClick={() => setBadgeText(preset)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    badgeText === preset
                      ? 'bg-orange-500 text-white'
                      : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700 border border-zinc-700'
                  }`}
                  data-testid={`button-preset-${preset}`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-zinc-300 mb-2">Önizleme</label>
            <div className="bg-zinc-800 rounded-lg p-4 flex items-center justify-center">
              <div className="relative w-32 h-40 bg-zinc-700 rounded-lg overflow-hidden">
                <div className="absolute inset-0 flex items-center justify-center text-zinc-500 text-xs">Ürün</div>
                {badgeText && (
                  <div className="absolute top-2 left-2 bg-red-600 text-white text-[10px] font-black px-2 py-1 rounded-md shadow-lg transform -rotate-2">
                    {badgeText}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-zinc-300 mb-2">Uygulama Kapsamı</label>
            <div className="flex gap-2">
              {[
                { key: 'all' as const, label: 'Tüm Ürünler' },
                { key: 'category' as const, label: 'Kategoriye Göre' },
                { key: 'select' as const, label: 'Seçim Yap' },
              ].map((opt) => (
                <button
                  key={opt.key}
                  onClick={() => setFilterMode(opt.key)}
                  className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors flex-1 ${
                    filterMode === opt.key
                      ? 'bg-orange-500/20 text-orange-400 border border-orange-500/50'
                      : 'bg-zinc-800 text-zinc-400 border border-zinc-700 hover:bg-zinc-700'
                  }`}
                  data-testid={`button-filter-${opt.key}`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {filterMode === 'category' && (
            <div>
              <select
                value={selectedCategoryId}
                onChange={(e) => setSelectedCategoryId(e.target.value)}
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2 text-white"
                data-testid="select-badge-category"
              >
                <option value="">Kategori seçin...</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>{cat.name}</option>
                ))}
              </select>
            </div>
          )}

          {filterMode === 'select' && (
            <div className="max-h-48 overflow-y-auto space-y-1 bg-zinc-800 border border-zinc-700 rounded-lg p-2">
              {products.map((p) => (
                <label
                  key={p.id}
                  className={`flex items-center gap-3 px-3 py-2 rounded-lg cursor-pointer transition-colors ${
                    selectedProductIds.includes(p.id) ? 'bg-orange-500/10' : 'hover:bg-zinc-700'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={selectedProductIds.includes(p.id)}
                    onChange={() => toggleProduct(p.id)}
                    className="rounded border-zinc-600 text-orange-500 focus:ring-orange-500"
                  />
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    {p.images?.[0] && (
                      <img src={p.images[0]} alt="" className="w-8 h-8 rounded object-cover" />
                    )}
                    <span className="text-sm text-white truncate">{p.name}</span>
                    {p.discountBadge && (
                      <span className="text-[10px] bg-red-600 text-white px-1.5 py-0.5 rounded font-bold shrink-0">{p.discountBadge}</span>
                    )}
                  </div>
                </label>
              ))}
            </div>
          )}

          <div className="text-sm text-zinc-500">
            {targetIds.length} ürün seçildi
          </div>

          {result && (
            <div className={`p-3 rounded-lg text-sm ${
              result.success
                ? 'bg-green-500/20 border border-green-500/50 text-green-400'
                : 'bg-red-500/20 border border-red-500/50 text-red-400'
            }`}>
              {result.message}
            </div>
          )}
        </div>

        <div className="p-6 border-t border-zinc-800 flex justify-between">
          <button
            onClick={handleRemove}
            disabled={isLoading || targetIds.length === 0}
            className="px-4 py-2 bg-zinc-800 text-red-400 rounded-lg hover:bg-zinc-700 transition-colors disabled:opacity-50 border border-zinc-700 text-sm font-medium"
            data-testid="button-remove-badge"
          >
            Etiketleri Kaldır
          </button>
          <div className="flex gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2 bg-zinc-800 text-white rounded-lg hover:bg-zinc-700 transition-colors"
            >
              İptal
            </button>
            <button
              onClick={handleApply}
              disabled={isLoading || targetIds.length === 0 || !badgeText}
              className="px-4 py-2 bg-gradient-to-r from-orange-600 to-red-600 text-white rounded-lg hover:from-orange-500 hover:to-red-500 transition-colors disabled:opacity-50 font-medium"
              data-testid="button-apply-badge"
            >
              {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Etiketi Uygula'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

const ALL_SIZES = ['S', 'M', 'L', 'XL', 'XXL', '2XL', '3XL'];

const COLOR_OPTIONS = [
  { name: 'Siyah', hex: '#000000' },
  { name: 'Beyaz', hex: '#FFFFFF' },
  { name: 'Gri', hex: '#6B7280' },
  { name: 'Lacivert', hex: '#1E3A5F' },
  { name: 'Kırmızı', hex: '#EF4444' },
  { name: 'Mavi', hex: '#3B82F6' },
  { name: 'Yeşil', hex: '#22C55E' },
  { name: 'Sarı', hex: '#EAB308' },
  { name: 'Turuncu', hex: '#F97316' },
  { name: 'Mor', hex: '#A855F7' },
  { name: 'Pembe', hex: '#EC4899' },
  { name: 'Kahverengi', hex: '#92400E' },
  { name: 'Bej', hex: '#D4C4A8' },
  { name: 'Bordo', hex: '#7C2D12' },
  { name: 'Antrasit', hex: '#374151' },
  { name: 'Haki', hex: '#6B8E23' },
];

function ProductModal({ 
  product, 
  categories, 
  onClose, 
  onSave, 
  isSaving 
}: { 
  product: Product | null; 
  categories: Category[];
  onClose: () => void; 
  onSave: (product: Partial<Product>) => void;
  isSaving: boolean;
}) {
  const generateSlug = (name: string) => {
    const turkishMap: { [key: string]: string } = {
      'ç': 'c', 'Ç': 'C', 'ğ': 'g', 'Ğ': 'G', 'ı': 'i', 'İ': 'I',
      'ö': 'o', 'Ö': 'O', 'ş': 's', 'Ş': 'S', 'ü': 'u', 'Ü': 'U'
    };
    return name
      .split('')
      .map(char => turkishMap[char] || char)
      .join('')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  };

  const [formData, setFormData] = useState({
    name: product?.name || '',
    slug: product?.slug || '',
    description: product?.description || '',
    sku: product?.sku || '',
    basePrice: product?.basePrice || '',
    categoryId: product?.categoryId || '',
    categoryIds: product?.categoryIds || (product?.categoryId ? [product.categoryId] : []) as string[],
    images: product?.images || [] as string[],
    availableSizes: product?.availableSizes || [],
    availableColors: product?.availableColors || [],
    isActive: product?.isActive ?? true,
    isFeatured: product?.isFeatured ?? false,
    isNew: product?.isNew ?? false,
    initialStock: '',
  });
  
  const regenerateSlug = () => {
    setFormData(prev => ({ ...prev, slug: generateSlug(prev.name) }));
  };

  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  
  // AI Description Generation
  const [aiStyle, setAiStyle] = useState<string>('professional');
  const [isGeneratingAI, setIsGeneratingAI] = useState(false);
  const [aiPreview, setAiPreview] = useState<string | null>(null);
  const [showAiPanel, setShowAiPanel] = useState(false);
  
  const aiStyles = [
    { id: 'professional', name: 'Profesyonel', description: 'Kurumsal ve güvenilir ton' },
    { id: 'energetic', name: 'Enerjik', description: 'Dinamik ve motive edici' },
    { id: 'minimal', name: 'Minimal', description: 'Kısa ve öz' },
    { id: 'luxury', name: 'Lüks', description: 'Premium ve sofistike' },
    { id: 'sporty', name: 'Sportif', description: 'Atletik ve performans odaklı' },
  ];
  
  const generateAIDescription = async () => {
    if (!product?.id) {
      alert('Önce ürünü kaydedin, ardından AI açıklaması oluşturabilirsiniz.');
      return;
    }
    
    setIsGeneratingAI(true);
    try {
      const res = await fetch(`/api/admin/products/${product.id}/generate-description`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ style: aiStyle }),
      });
      
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || 'AI açıklaması oluşturulamadı');
      }
      
      const data = await res.json();
      setAiPreview(data.description);
    } catch (error) {
      console.error('AI generation error:', error);
      alert(error instanceof Error ? error.message : 'AI açıklaması oluşturulamadı');
    } finally {
      setIsGeneratingAI(false);
    }
  };
  
  const applyAIDescription = () => {
    if (aiPreview) {
      setFormData({ ...formData, description: aiPreview });
      setAiPreview(null);
      setShowAiPanel(false);
    }
  };
  
  const [previewSize, setPreviewSize] = useState<string | null>(formData.availableSizes[0] || null);
  const [previewColor, setPreviewColor] = useState<{name: string; hex: string} | null>(formData.availableColors[0] || null);
  const [previewImage, setPreviewImage] = useState(0);
  const [showPreview, setShowPreview] = useState(false);

  const toggleSize = (size: string) => {
    setFormData(prev => {
      const isRemoving = prev.availableSizes.includes(size);
      const newSizes = isRemoving
        ? prev.availableSizes.filter(s => s !== size)
        : [...prev.availableSizes, size];
      
      if (isRemoving && previewSize === size) {
        setPreviewSize(newSizes[0] || null);
      } else if (!isRemoving && newSizes.length === 1) {
        setPreviewSize(size);
      }
      
      return { ...prev, availableSizes: newSizes };
    });
  };

  const toggleColor = (color: { name: string; hex: string }) => {
    setFormData(prev => {
      const isRemoving = prev.availableColors.some(c => c.name === color.name);
      const newColors = isRemoving
        ? prev.availableColors.filter(c => c.name !== color.name)
        : [...prev.availableColors, color];
      
      if (isRemoving && previewColor?.name === color.name) {
        setPreviewColor(newColors[0] || null);
      } else if (!isRemoving && newColors.length === 1) {
        setPreviewColor(color);
      }
      
      return { ...prev, availableColors: newColors };
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      setPendingFiles(prev => [...prev, ...Array.from(e.target.files!)]);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const files = Array.from(e.dataTransfer.files).filter(f => f.type.startsWith('image/'));
    setPendingFiles(prev => [...prev, ...files]);
  };

  const removePendingFile = (index: number) => {
    setPendingFiles(prev => prev.filter((_, i) => i !== index));
  };

  const removeExistingImage = (index: number) => {
    setFormData(prev => ({
      ...prev,
      images: prev.images.filter((_, i) => i !== index)
    }));
  };

  const [uploadError, setUploadError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);
    
    let uploadedUrls: string[] = [];
    
    if (pendingFiles.length > 0) {
      setIsUploading(true);
      try {
        const formDataUpload = new FormData();
        pendingFiles.forEach(file => formDataUpload.append('images', file));
        
        const response = await fetch('/api/admin/upload/products', {
          method: 'POST',
          body: formDataUpload,
          credentials: 'include',
        });
        
        if (response.ok) {
          const data = await response.json();
          uploadedUrls = data.urls;
          setPendingFiles([]);
        } else {
          setUploadError('Resim yüklenemedi. Lütfen tekrar deneyin.');
          setIsUploading(false);
          return;
        }
      } catch (error) {
        console.error('Upload failed:', error);
        setUploadError('Resim yüklenemedi. Lütfen tekrar deneyin.');
        setIsUploading(false);
        return;
      } finally {
        setIsUploading(false);
      }
    }
    
    onSave({
      ...product,
      ...formData,
      slug: formData.slug || generateSlug(formData.name),
      images: [...formData.images, ...uploadedUrls],
    });
  };

  return (
    <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl w-full max-w-5xl max-h-[90vh] overflow-auto">
        <div className="flex items-center justify-between p-6 border-b border-zinc-800">
          <h3 className="text-xl font-semibold text-white">
            {product ? 'Ürün Düzenle' : 'Yeni Ürün Ekle'}
          </h3>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setShowPreview(!showPreview)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                showPreview ? 'bg-white text-black' : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700'
              }`}
              data-testid="button-toggle-preview"
            >
              <Eye className="w-4 h-4" />
              Önizleme
            </button>
            <button onClick={onClose} className="p-2 hover:bg-zinc-800 rounded-lg text-zinc-400 hover:text-white">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
        
        <div className={`flex ${showPreview ? 'flex-row' : 'flex-col'}`}>
        <form onSubmit={handleSubmit} className={`p-6 space-y-4 ${showPreview ? 'w-1/2 border-r border-zinc-800' : 'w-full'}`}>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-zinc-400 mb-2">Ürün Adı</label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full px-4 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-white focus:outline-none focus:border-zinc-500"
                required
                data-testid="input-product-name"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-zinc-400 mb-2">Stok Kodu (SKU)</label>
              <input
                type="text"
                value={formData.sku}
                onChange={(e) => setFormData({ ...formData, sku: e.target.value })}
                className="w-full px-4 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-white focus:outline-none focus:border-zinc-500"
                placeholder="Örn: HNK-001"
                data-testid="input-product-sku"
              />
            </div>
          </div>
          
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block text-sm font-medium text-zinc-400">URL Slug</label>
              <button
                type="button"
                onClick={regenerateSlug}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-zinc-700 hover:bg-zinc-600 text-white text-xs font-medium rounded-lg transition-all"
                data-testid="button-regenerate-slug"
              >
                <RefreshCw className="w-3 h-3" />
                İsimden Oluştur
              </button>
            </div>
            <input
              type="text"
              value={formData.slug}
              onChange={(e) => setFormData({ ...formData, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') })}
              className="w-full px-4 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-white focus:outline-none focus:border-zinc-500"
              placeholder="urun-adi-slug"
              data-testid="input-product-slug"
            />
            <p className="text-xs text-zinc-500 mt-1">Site URL'sinde görünecek: hank.com.tr/urun/{formData.slug || 'slug'}</p>
          </div>
          
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block text-sm font-medium text-zinc-400">Açıklama</label>
              {product?.id && (
                <button
                  type="button"
                  onClick={() => setShowAiPanel(!showAiPanel)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white text-xs font-medium rounded-lg transition-all"
                  data-testid="button-ai-description"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  AI ile Oluştur
                </button>
              )}
            </div>
            
            {showAiPanel && (
              <div className="mb-3 p-4 bg-zinc-800/50 border border-purple-500/30 rounded-xl space-y-3">
                <div className="flex items-center gap-2 text-purple-400 text-sm font-medium">
                  <Wand2 className="w-4 h-4" />
                  AI Açıklama Oluşturucu
                </div>
                
                <div>
                  <label className="block text-xs text-zinc-500 mb-1.5">Yazım Stili</label>
                  <div className="grid grid-cols-5 gap-1.5">
                    {aiStyles.map((style) => (
                      <button
                        key={style.id}
                        type="button"
                        onClick={() => setAiStyle(style.id)}
                        className={`px-2 py-1.5 text-xs rounded-lg transition-all ${
                          aiStyle === style.id
                            ? 'bg-purple-600 text-white'
                            : 'bg-zinc-700 text-zinc-300 hover:bg-zinc-600'
                        }`}
                        title={style.description}
                        data-testid={`button-ai-style-${style.id}`}
                      >
                        {style.name}
                      </button>
                    ))}
                  </div>
                </div>
                
                <button
                  type="button"
                  onClick={generateAIDescription}
                  disabled={isGeneratingAI}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-medium rounded-lg transition-all"
                  data-testid="button-ai-generate"
                >
                  {isGeneratingAI ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Oluşturuluyor...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      Açıklama Oluştur
                    </>
                  )}
                </button>
                
                {aiPreview && (
                  <div className="space-y-2">
                    <div className="text-xs text-zinc-500">Önizleme:</div>
                    <div 
                      className="p-3 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-zinc-300 max-h-40 overflow-y-auto prose prose-sm prose-invert"
                      dangerouslySetInnerHTML={{ __html: aiPreview }}
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={applyAIDescription}
                        className="flex-1 px-3 py-1.5 bg-green-600 hover:bg-green-500 text-white text-xs font-medium rounded-lg transition-colors"
                        data-testid="button-ai-apply"
                      >
                        <Check className="w-3.5 h-3.5 inline mr-1" />
                        Uygula
                      </button>
                      <button
                        type="button"
                        onClick={generateAIDescription}
                        disabled={isGeneratingAI}
                        className="flex-1 px-3 py-1.5 bg-zinc-700 hover:bg-zinc-600 text-white text-xs font-medium rounded-lg transition-colors"
                        data-testid="button-ai-regenerate"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 inline mr-1 ${isGeneratingAI ? 'animate-spin' : ''}`} />
                        Yeniden Oluştur
                      </button>
                      <button
                        type="button"
                        onClick={() => { setAiPreview(null); setShowAiPanel(false); }}
                        className="px-3 py-1.5 bg-zinc-700 hover:bg-zinc-600 text-white text-xs font-medium rounded-lg transition-colors"
                        data-testid="button-ai-cancel"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
            
            <textarea
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              rows={5}
              className="w-full px-4 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-white focus:outline-none focus:border-zinc-500 font-mono text-sm"
              placeholder="Ürün açıklaması (HTML destekler)..."
              data-testid="input-product-description"
            />
            {formData.description && formData.description.includes('<') && (
              <div className="mt-2">
                <div className="text-xs text-zinc-500 mb-1">Önizleme:</div>
                <div 
                  className="p-3 bg-zinc-800/50 border border-zinc-700 rounded-lg text-sm text-zinc-300 prose prose-sm prose-invert max-w-none"
                  dangerouslySetInnerHTML={{ __html: formData.description }}
                />
              </div>
            )}
          </div>
          
          <div className={`grid ${!product ? 'grid-cols-3' : 'grid-cols-2'} gap-4`}>
            <div>
              <label className="block text-sm font-medium text-zinc-400 mb-2">Fiyat (₺)</label>
              <input
                type="text"
                value={formData.basePrice}
                onChange={(e) => setFormData({ ...formData, basePrice: e.target.value })}
                className="w-full px-4 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-white focus:outline-none focus:border-zinc-500"
                required
                data-testid="input-product-price"
              />
            </div>
            {!product && (
              <div>
                <label className="block text-sm font-medium text-zinc-400 mb-2">Başlangıç Stoğu</label>
                <input
                  type="number"
                  value={formData.initialStock}
                  onChange={(e) => setFormData({ ...formData, initialStock: e.target.value })}
                  placeholder="Tüm varyasyonlar için"
                  className="w-full px-4 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-white focus:outline-none focus:border-zinc-500"
                  min="0"
                  data-testid="input-product-stock"
                />
                <p className="text-xs text-zinc-500 mt-1">Tüm beden/renk kombinasyonlarına uygulanır</p>
              </div>
            )}
            <div>
              <label className="block text-sm font-medium text-zinc-400 mb-2">Kategoriler</label>
              <div className="flex flex-wrap gap-2">
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      const newIds = formData.categoryIds.includes(cat.id)
                        ? formData.categoryIds.filter(id => id !== cat.id)
                        : [...formData.categoryIds, cat.id];
                      setFormData({
                        ...formData,
                        categoryIds: newIds,
                        categoryId: newIds[0] || ''
                      });
                    }}
                    className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                      formData.categoryIds.includes(cat.id)
                        ? 'bg-white text-black'
                        : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700'
                    }`}
                    data-testid={`button-category-${cat.id}`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
              {formData.categoryIds.length === 0 && (
                <p className="text-xs text-red-400 mt-1">En az bir kategori seçin</p>
              )}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-zinc-400 mb-2">Bedenler</label>
            <div className="flex flex-wrap gap-2">
              {ALL_SIZES.map((size) => (
                <button
                  key={size}
                  type="button"
                  onClick={() => toggleSize(size)}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                    formData.availableSizes.includes(size)
                      ? 'bg-white text-black'
                      : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700'
                  }`}
                  data-testid={`button-size-${size}`}
                >
                  {size}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-zinc-400 mb-2">Renkler</label>
            <div className="flex flex-wrap gap-2">
              {COLOR_OPTIONS.map((color) => (
                <button
                  key={color.name}
                  type="button"
                  onClick={() => toggleColor(color)}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm transition-colors ${
                    formData.availableColors.some(c => c.name === color.name)
                      ? 'bg-zinc-700 ring-2 ring-white'
                      : 'bg-zinc-800 hover:bg-zinc-700'
                  }`}
                  data-testid={`button-color-${color.name}`}
                >
                  <span 
                    className="w-4 h-4 rounded-full border border-zinc-600" 
                    style={{ backgroundColor: color.hex }}
                  />
                  <span className="text-zinc-300">{color.name}</span>
                </button>
              ))}
            </div>
          </div>
          
          <div>
            <label className="block text-sm font-medium text-zinc-400 mb-2">Ürün Resimleri</label>
            
            {uploadError && (
              <div className="mb-3 p-3 bg-red-900/30 border border-red-600 rounded-lg text-red-400 text-sm">
                {uploadError}
              </div>
            )}
            
            <div 
              className={`border-2 border-dashed rounded-lg p-6 text-center transition-colors ${
                dragOver ? 'border-white bg-zinc-800' : 'border-zinc-700 hover:border-zinc-500'
              }`}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
            >
              <input
                type="file"
                multiple
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
                id="image-upload"
                data-testid="input-product-images"
              />
              <label htmlFor="image-upload" className="cursor-pointer">
                <Upload className="w-8 h-8 mx-auto mb-2 text-zinc-500" />
                <p className="text-sm text-zinc-400">
                  Resimleri sürükleyip bırakın veya <span className="text-white underline">seçin</span>
                </p>
                <p className="text-xs text-zinc-500 mt-1">PNG, JPG, WEBP (max 10MB)</p>
              </label>
            </div>

            {(formData.images.length > 0 || pendingFiles.length > 0) && (
              <div className="mt-4 grid grid-cols-4 gap-3">
                {formData.images.map((image, index) => (
                  <div key={`existing-${index}`} className="relative group aspect-square">
                    <img
                      src={image}
                      alt={`Ürün ${index + 1}`}
                      className={`w-full h-full object-cover rounded-lg cursor-pointer transition-all ${
                        index === 0 ? 'ring-2 ring-white' : 'hover:ring-2 hover:ring-zinc-500'
                      }`}
                      onClick={() => {
                        if (index !== 0) {
                          const newImages = [...formData.images];
                          const [selected] = newImages.splice(index, 1);
                          newImages.unshift(selected);
                          setFormData({ ...formData, images: newImages });
                        }
                      }}
                      title={index === 0 ? 'Ana fotoğraf' : 'Ana fotoğraf olarak ayarla'}
                    />
                    <button
                      type="button"
                      onClick={() => removeExistingImage(index)}
                      className="absolute top-1 right-1 w-6 h-6 bg-red-600 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <X className="w-4 h-4" />
                    </button>
                    {index === 0 ? (
                      <span className="absolute bottom-1 left-1 text-[10px] bg-white text-black px-1.5 py-0.5 rounded font-medium">
                        Ana
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          const newImages = [...formData.images];
                          const [selected] = newImages.splice(index, 1);
                          newImages.unshift(selected);
                          setFormData({ ...formData, images: newImages });
                        }}
                        className="absolute bottom-1 left-1 text-[10px] bg-zinc-700 text-white px-1.5 py-0.5 rounded font-medium opacity-0 group-hover:opacity-100 transition-opacity hover:bg-zinc-600"
                      >
                        Ana Yap
                      </button>
                    )}
                  </div>
                ))}
                {pendingFiles.map((file, index) => (
                  <div key={`pending-${index}`} className="relative group aspect-square">
                    <img
                      src={URL.createObjectURL(file)}
                      alt={`Yeni ${index + 1}`}
                      className="w-full h-full object-cover rounded-lg ring-2 ring-green-500"
                    />
                    <button
                      type="button"
                      onClick={() => removePendingFile(index)}
                      className="absolute top-1 right-1 w-6 h-6 bg-red-600 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <X className="w-4 h-4" />
                    </button>
                    <span className="absolute bottom-1 left-1 text-[10px] bg-green-600 text-white px-1.5 py-0.5 rounded font-medium">
                      Yeni
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
          
          <div className="flex flex-wrap gap-6">
            {/* Active/Inactive Toggle Switch */}
            <div className="flex items-center gap-3">
              <span className="text-sm text-zinc-400">Ürün Durumu:</span>
              <button
                type="button"
                onClick={() => setFormData({ ...formData, isActive: !formData.isActive })}
                className={`relative w-14 h-7 rounded-full transition-colors ${
                  formData.isActive ? 'bg-emerald-500' : 'bg-zinc-600'
                }`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 w-6 h-6 bg-white rounded-full transition-transform shadow ${
                    formData.isActive ? 'translate-x-7' : 'translate-x-0'
                  }`}
                />
              </button>
              <span className={`text-sm font-medium ${formData.isActive ? 'text-emerald-400' : 'text-red-400'}`}>
                {formData.isActive ? 'Aktif' : 'Pasif'}
              </span>
            </div>
            
            <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={formData.isFeatured}
                onChange={(e) => setFormData({ ...formData, isFeatured: e.target.checked })}
                className="w-4 h-4 rounded bg-zinc-700 border-zinc-600"
              />
              Öne Çıkan
            </label>
            <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={formData.isNew}
                onChange={(e) => setFormData({ ...formData, isNew: e.target.checked })}
                className="w-4 h-4 rounded bg-zinc-700 border-zinc-600"
              />
              Yeni
            </label>
          </div>
          
          <div className="flex justify-end gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-2 bg-zinc-800 text-white rounded-lg hover:bg-zinc-700 transition-colors"
            >
              İptal
            </button>
            <button
              type="submit"
              disabled={isSaving || isUploading}
              className="px-6 py-2 bg-white text-black rounded-lg font-medium hover:bg-zinc-200 transition-colors disabled:opacity-50 flex items-center gap-2"
              data-testid="button-save-product"
            >
              {(isSaving || isUploading) && <Loader2 className="w-4 h-4 animate-spin" />}
              {isUploading ? 'Yükleniyor...' : isSaving ? 'Kaydediliyor...' : 'Kaydet'}
            </button>
          </div>
        </form>
        
        {showPreview && (
          <div className="w-1/2 p-6 bg-zinc-950/50 max-h-[calc(90vh-80px)] overflow-y-auto">
            <div className="sticky top-0 bg-zinc-950/80 backdrop-blur-sm py-2 mb-4 -mt-2 z-10">
              <h4 className="text-sm font-medium text-zinc-400 uppercase tracking-wider flex items-center gap-2">
                <Eye className="w-4 h-4" />
                Müşteri Görünümü Önizlemesi
              </h4>
            </div>
            
            <div className="space-y-6">
              {(formData.images.length > 0 || pendingFiles.length > 0) && (
                <div className="space-y-3">
                  <div className="aspect-[4/5] bg-zinc-800 rounded-xl overflow-hidden">
                    {formData.images[previewImage] ? (
                      <img 
                        src={formData.images[previewImage]} 
                        alt="Önizleme" 
                        className="w-full h-full object-cover"
                      />
                    ) : pendingFiles[0] ? (
                      <img 
                        src={URL.createObjectURL(pendingFiles[0])} 
                        alt="Yeni" 
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-zinc-600">
                        <Package className="w-16 h-16" />
                      </div>
                    )}
                  </div>
                  {formData.images.length > 1 && (
                    <div className="flex gap-2 overflow-x-auto pb-2">
                      {formData.images.map((img, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setPreviewImage(idx)}
                          className={`w-16 h-20 rounded-lg overflow-hidden shrink-0 transition-all ${
                            previewImage === idx ? 'ring-2 ring-white' : 'opacity-60 hover:opacity-100'
                          }`}
                        >
                          <img src={img} alt={`Thumbnail ${idx + 1}`} className="w-full h-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              
              <div>
                <p className="text-xs text-zinc-500 uppercase tracking-wider mb-1">
                  {formData.sku || 'SKU'}
                </p>
                <h3 className="text-xl font-bold text-white">
                  {formData.name || 'Ürün Adı'}
                </h3>
                <p className="text-2xl font-bold text-white mt-2">
                  {formData.basePrice ? `${parseFloat(formData.basePrice).toLocaleString('tr-TR')} ₺` : '0 ₺'}
                </p>
              </div>
              
              {formData.availableColors.length > 0 && (
                <div>
                  <p className="text-sm text-zinc-400 mb-2">
                    Renk: <span className="text-white">{previewColor?.name || formData.availableColors[0]?.name}</span>
                  </p>
                  <div className="flex gap-2">
                    {formData.availableColors.map((color) => {
                      const isSelected = previewColor?.name === color.name || (!previewColor && color.name === formData.availableColors[0]?.name);
                      const isLight = color.hex === '#FFFFFF' || color.hex === '#D4C4A8';
                      return (
                        <button
                          key={color.name}
                          type="button"
                          onClick={() => setPreviewColor(color)}
                          className={`w-8 h-8 rounded-full transition-all ${isSelected ? 'ring-2 ring-white ring-offset-2 ring-offset-zinc-900' : ''} ${isLight ? 'border border-zinc-600' : ''}`}
                          style={{ backgroundColor: color.hex }}
                          title={color.name}
                        />
                      );
                    })}
                  </div>
                </div>
              )}
              
              {formData.availableSizes.length > 0 && (
                <div>
                  <p className="text-sm text-zinc-400 mb-2">
                    Beden: <span className="text-white">{previewSize || formData.availableSizes[0]}</span>
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {formData.availableSizes.map((size) => {
                      const isSelected = previewSize === size || (!previewSize && size === formData.availableSizes[0]);
                      return (
                        <button
                          key={size}
                          type="button"
                          onClick={() => setPreviewSize(size)}
                          className={`min-w-[48px] h-10 px-3 rounded-lg text-sm font-medium transition-all ${
                            isSelected 
                              ? 'bg-white text-black' 
                              : 'bg-zinc-800 text-white hover:bg-zinc-700'
                          }`}
                        >
                          {size}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              
              {formData.description && (
                <div>
                  <p className="text-sm text-zinc-400 mb-2">Açıklama</p>
                  <p className="text-sm text-zinc-300 leading-relaxed">
                    {formData.description}
                  </p>
                </div>
              )}
              
              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  className="flex-1 h-12 bg-white text-black rounded-xl font-bold text-sm"
                  disabled
                >
                  SEPETE EKLE
                </button>
              </div>
              
              <div className="mt-4 p-3 bg-zinc-800/50 rounded-lg border border-zinc-700/50">
                <p className="text-xs text-zinc-500">
                  Bu önizleme, müşterilerin ürün sayfasında göreceği görünümü yansıtır. 
                  Kaydet'e tıkladığınızda seçtiğiniz bedenler ve renkler ürün sayfasında görünecektir.
                </p>
              </div>
            </div>
          </div>
        )}
        </div>
      </div>
    </div>
  );
}

function CategoryModal({ 
  category, 
  onClose, 
  onSave, 
  isSaving 
}: { 
  category: Category | null; 
  onClose: () => void; 
  onSave: (category: Partial<Category>) => void;
  isSaving: boolean;
}) {
  const generateSlug = (name: string) => {
    const turkishMap: { [key: string]: string } = {
      'ç': 'c', 'Ç': 'C', 'ğ': 'g', 'Ğ': 'G', 'ı': 'i', 'İ': 'I',
      'ö': 'o', 'Ö': 'O', 'ş': 's', 'Ş': 'S', 'ü': 'u', 'Ü': 'U'
    };
    return name
      .split('')
      .map(char => turkishMap[char] || char)
      .join('')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  };

  const [formData, setFormData] = useState({
    name: category?.name || '',
    image: category?.image || '',
    displayOrder: category?.displayOrder || 0,
    showOnHomepage: category?.showOnHomepage ?? true,
  });
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(category?.image || null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) {
        setUploadError('Dosya boyutu 10MB\'dan küçük olmalı');
        return;
      }
      setPendingFile(file);
      setPreviewUrl(URL.createObjectURL(file));
      setUploadError(null);
    }
  };

  const removeImage = () => {
    setPendingFile(null);
    setPreviewUrl(null);
    setFormData({ ...formData, image: '' });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    let imageUrl = formData.image;
    
    if (pendingFile) {
      setIsUploading(true);
      try {
        const uploadFormData = new FormData();
        uploadFormData.append('images', pendingFile);
        
        const response = await fetch('/api/admin/upload/categories', {
          method: 'POST',
          body: uploadFormData,
          credentials: 'include',
        });
        
        if (!response.ok) throw new Error('Yükleme başarısız');
        
        const data = await response.json();
        imageUrl = data.urls[0];
      } catch (error) {
        setUploadError('Görsel yüklenirken hata oluştu');
        setIsUploading(false);
        return;
      }
      setIsUploading(false);
    }
    
    onSave({
      ...category,
      ...formData,
      image: imageUrl,
      slug: category?.slug || generateSlug(formData.name),
    });
  };

  return (
    <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl w-full max-w-md">
        <div className="flex items-center justify-between p-6 border-b border-zinc-800">
          <h3 className="text-xl font-semibold text-white">
            {category ? 'Kategori Düzenle' : 'Yeni Kategori Ekle'}
          </h3>
          <button onClick={onClose} className="p-2 hover:bg-zinc-800 rounded-lg text-zinc-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>
        
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-zinc-400 mb-2">Kategori Adı</label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full px-4 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-white focus:outline-none focus:border-zinc-500"
              required
              data-testid="input-category-name"
            />
          </div>
          
          <div>
            <label className="block text-sm font-medium text-zinc-400 mb-2">Kategori Görseli</label>
            
            {uploadError && (
              <div className="mb-3 p-3 bg-red-900/50 border border-red-800 rounded-lg text-red-300 text-sm">
                {uploadError}
              </div>
            )}
            
            {previewUrl ? (
              <div className="relative group">
                <img
                  src={previewUrl}
                  alt="Kategori görseli"
                  className="w-full h-40 object-cover rounded-lg border border-zinc-700"
                />
                <button
                  type="button"
                  onClick={removeImage}
                  className="absolute top-2 right-2 w-8 h-8 bg-red-600 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  <X className="w-4 h-4 text-white" />
                </button>
                <div className="mt-2">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="hidden"
                    id="category-image-upload"
                  />
                  <label 
                    htmlFor="category-image-upload" 
                    className="text-sm text-zinc-400 hover:text-white cursor-pointer underline"
                  >
                    Değiştir
                  </label>
                </div>
              </div>
            ) : (
              <div className="border-2 border-dashed border-zinc-700 rounded-lg p-6 text-center hover:border-zinc-500 transition-colors">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                  id="category-image-upload"
                  data-testid="input-category-image"
                />
                <label htmlFor="category-image-upload" className="cursor-pointer">
                  <Upload className="w-8 h-8 mx-auto mb-2 text-zinc-500" />
                  <p className="text-sm text-zinc-400">
                    Görsel yüklemek için <span className="text-white underline">tıklayın</span>
                  </p>
                  <p className="text-xs text-zinc-500 mt-1">PNG, JPG, WEBP (max 10MB)</p>
                </label>
              </div>
            )}
          </div>
          
          <div>
            <label className="block text-sm font-medium text-zinc-400 mb-2">Sıralama</label>
            <input
              type="number"
              value={formData.displayOrder}
              onChange={(e) => setFormData({ ...formData, displayOrder: parseInt(e.target.value) || 0 })}
              className="w-full px-4 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-white focus:outline-none focus:border-zinc-500"
              data-testid="input-category-order"
            />
          </div>

          <button
            type="button"
            onClick={() => setFormData({ ...formData, showOnHomepage: !formData.showOnHomepage })}
            className="w-full flex items-center justify-between gap-3 p-3 bg-zinc-800/60 border border-zinc-700 rounded-lg hover:border-zinc-600 transition-colors"
            data-testid="toggle-show-on-homepage"
          >
            <div className="flex items-center gap-3 text-left">
              <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${formData.showOnHomepage ? 'bg-purple-500/20 text-purple-400' : 'bg-zinc-700 text-zinc-500'}`}>
                <Home className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-medium text-white">Ana sayfada göster</p>
                <p className="text-xs text-zinc-500">Kategori, ana sayfadaki kategori bandında görünür</p>
              </div>
            </div>
            <div className={`relative w-11 h-6 rounded-full transition-colors ${formData.showOnHomepage ? 'bg-purple-500' : 'bg-zinc-700'}`}>
              <div className={`absolute top-0.5 w-5 h-5 bg-white rounded-full transition-transform ${formData.showOnHomepage ? 'translate-x-5' : 'translate-x-0.5'}`} />
            </div>
          </button>

          <div className="flex justify-end gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-2 bg-zinc-800 text-white rounded-lg hover:bg-zinc-700 transition-colors"
            >
              İptal
            </button>
            <button
              type="submit"
              disabled={isSaving || isUploading}
              className="px-6 py-2 bg-white text-black rounded-lg font-medium hover:bg-zinc-200 transition-colors disabled:opacity-50"
              data-testid="button-save-category"
            >
              {isUploading ? 'Yükleniyor...' : isSaving ? 'Kaydediliyor...' : 'Kaydet'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function OrderDetailModal({ order, onClose, onRefresh }: { order: Order; onClose: () => void; onRefresh?: () => void }) {
  const [detailOrder, setDetailOrder] = useState<Order & {
    subtotal?: string;
    shippingCost?: string;
    discountAmount?: string;
    couponCode?: string | null;
    campaignDiscountAmount?: string;
    campaignDiscountDetails?: {
      campaignName?: string | null;
      discountedItems?: Array<{ productId: string; variantId?: string | null; quantity: number; discountAmount: string }>;
    } | null;
  }>(order);
  const [status, setStatus] = useState(order.status);
  const [trackingNumber, setTrackingNumber] = useState('');
  const [trackingUrl, setTrackingUrl] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [orderItems, setOrderItems] = useState<any[]>([]);
  const [notes, setNotes] = useState<any[]>([]);
  const [newNote, setNewNote] = useState('');

  useEffect(() => {
    // Fetch order details including items
    fetch(`/api/admin/orders/${order.id}`, { credentials: 'include' })
      .then(res => res.json())
      .then(data => {
        setDetailOrder(data);
        if (data.items) setOrderItems(data.items);
        if (data.status) setStatus(data.status);
        if (data.trackingNumber) setTrackingNumber(data.trackingNumber);
        if (data.trackingUrl) setTrackingUrl(data.trackingUrl);
      });
    
    // Fetch order notes
    fetch(`/api/admin/orders/${order.id}/notes`, { credentials: 'include' })
      .then(res => res.json())
      .then(data => setNotes(data));
  }, [order.id]);

  const handleStatusUpdate = async () => {
    setIsUpdating(true);
    try {
      const payload: any = { status };
      
      // Include tracking number when changing to shipped
      if (status === 'shipped' && trackingNumber) {
        payload.trackingNumber = trackingNumber;
      }
      
      await fetch(`/api/admin/orders/${order.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        credentials: 'include',
      });
      onRefresh?.();
      onClose();
    } catch (error) {
      console.error('Status update failed:', error);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleTrackingUpdate = async () => {
    setIsUpdating(true);
    try {
      await fetch(`/api/admin/orders/${order.id}/tracking`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          trackingNumber, 
          trackingUrl: trackingUrl || `https://www.dhl.com/tr-tr/home/takip.html?tracking-id=${trackingNumber}`,
          shippingCarrier: 'DHL E-Commerce'
        }),
        credentials: 'include',
      });
      
      // Update status to shipped if tracking is added
      if (status !== 'shipped' && status !== 'delivered') {
        await fetch(`/api/admin/orders/${order.id}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'shipped' }),
          credentials: 'include',
        });
        setStatus('shipped');
      }
      onRefresh?.();
    } catch (error) {
      console.error('Tracking update failed:', error);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleCancelOrder = async () => {
    setIsUpdating(true);
    try {
      await fetch(`/api/admin/orders/${order.id}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: cancelReason }),
        credentials: 'include',
      });
      setStatus('cancelled');
      setShowCancelConfirm(false);
      onRefresh?.();
    } catch (error) {
      console.error('Cancel order failed:', error);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleAddNote = async () => {
    if (!newNote.trim()) return;
    try {
      const res = await fetch(`/api/admin/orders/${order.id}/notes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: newNote }),
        credentials: 'include',
      });
      const note = await res.json();
      setNotes([note, ...notes]);
      setNewNote('');
    } catch (error) {
      console.error('Add note failed:', error);
    }
  };

  const statusOptions = [
    { value: 'pending', label: 'Beklemede', color: 'bg-yellow-500' },
    { value: 'processing', label: 'Hazırlanıyor', color: 'bg-blue-500' },
    { value: 'shipped', label: 'Kargoya Verildi', color: 'bg-purple-500' },
    { value: 'delivered', label: 'Teslim Edildi', color: 'bg-green-500' },
    { value: 'cancelled', label: 'İptal Edildi', color: 'bg-red-500' },
  ];

  return (
    <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4 overflow-y-auto">
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl w-full max-w-2xl my-4">
        <div className="flex items-center justify-between p-6 border-b border-zinc-800">
          <div>
            <h3 className="text-xl font-semibold text-white">Sipariş Detayı</h3>
            <p className="text-sm text-zinc-400 font-mono">{order.orderNumber}</p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-zinc-800 rounded-lg text-zinc-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>
        
        <div className="p-6 space-y-6 max-h-[70vh] overflow-y-auto">
          {/* Customer Info */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-sm text-zinc-500 mb-1">Müşteri</p>
              <p className="text-white font-medium">{order.customerName}</p>
              <p className="text-zinc-400 text-sm">{order.customerEmail}</p>
              <p className="text-zinc-400 text-sm">{order.customerPhone}</p>
            </div>
            <div>
              <p className="text-sm text-zinc-500 mb-1">Teslimat Adresi</p>
              <p className="text-zinc-300 text-sm">{order.shippingAddress?.address}</p>
              <p className="text-zinc-400 text-sm">{order.shippingAddress?.district}, {order.shippingAddress?.city}</p>
              <p className="text-zinc-400 text-sm">{order.shippingAddress?.postalCode}</p>
            </div>
          </div>

          {/* Order Items */}
          {orderItems.length > 0 && (
            <div>
              <p className="text-sm text-zinc-500 mb-2">Sipariş Kalemleri</p>
              <div className="bg-zinc-800 rounded-lg p-3 space-y-2">
                {orderItems.map((item: any, index: number) => (
                  <div key={index} className="flex justify-between items-center text-sm">
                    <div>
                      <p className="text-white">{item.productName}</p>
                      {item.variantDetails && <p className="text-zinc-400 text-xs">{item.variantDetails}</p>}
                    </div>
                    <div className="text-right">
                      <p className="text-white">{item.quantity} x {item.price}₺</p>
                      <p className="text-zinc-400 text-xs">{item.subtotal}₺</p>
                    </div>
                  </div>
                ))}
              </div>
              <OrderPriceSummary
                order={detailOrder}
                className="mt-3 pt-3 border-t border-zinc-700"
                totalClassName="text-white text-xl font-bold pt-2 border-t border-zinc-700"
              />
            </div>
          )}

          {/* Status Management */}
          <div className="bg-zinc-800/50 rounded-lg p-4">
            <p className="text-sm text-zinc-500 mb-3">Sipariş Durumu</p>
            <div className="flex gap-3 items-center">
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                disabled={status === 'cancelled'}
                className="flex-1 px-4 py-2 bg-zinc-700 border border-zinc-600 rounded-lg text-white focus:outline-none"
              >
                {statusOptions.map(opt => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
              <button
                onClick={handleStatusUpdate}
                disabled={isUpdating || status === order.status || status === 'cancelled'}
                className="px-4 py-2 bg-white text-black rounded-lg font-medium hover:bg-zinc-200 disabled:opacity-50"
              >
                Güncelle
              </button>
            </div>
          </div>

          {/* DHL Tracking */}
          <div className="bg-zinc-800/50 rounded-lg p-4">
            <p className="text-sm text-zinc-500 mb-3">DHL E-Commerce Kargo</p>
            <div className="space-y-3">
              <input
                type="text"
                placeholder="Takip Numarası"
                value={trackingNumber}
                onChange={(e) => setTrackingNumber(e.target.value)}
                className="w-full px-4 py-2 bg-zinc-700 border border-zinc-600 rounded-lg text-white focus:outline-none"
              />
              <input
                type="text"
                placeholder="Takip URL (opsiyonel - otomatik oluşturulur)"
                value={trackingUrl}
                onChange={(e) => setTrackingUrl(e.target.value)}
                className="w-full px-4 py-2 bg-zinc-700 border border-zinc-600 rounded-lg text-white focus:outline-none"
              />
              <button
                onClick={handleTrackingUpdate}
                disabled={isUpdating || !trackingNumber}
                className="w-full px-4 py-2 bg-purple-600 text-white rounded-lg font-medium hover:bg-purple-700 disabled:opacity-50"
              >
                Kargoya Ver
              </button>
            </div>
          </div>

          {/* Notes */}
          <div>
            <p className="text-sm text-zinc-500 mb-2">Notlar</p>
            <div className="flex gap-2 mb-3">
              <input
                type="text"
                placeholder="Not ekle..."
                value={newNote}
                onChange={(e) => setNewNote(e.target.value)}
                className="flex-1 px-4 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-white focus:outline-none"
              />
              <button
                onClick={handleAddNote}
                className="px-4 py-2 bg-zinc-700 text-white rounded-lg hover:bg-zinc-600"
              >
                Ekle
              </button>
            </div>
            {notes.length > 0 && (
              <div className="space-y-2 max-h-32 overflow-y-auto">
                {notes.map((note: any) => (
                  <div key={note.id} className="bg-zinc-800 rounded-lg p-2 text-sm">
                    <p className="text-white">{note.content}</p>
                    <p className="text-zinc-500 text-xs mt-1">
                      {new Date(note.createdAt).toLocaleString('tr-TR')}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Cancel Order */}
          {status !== 'cancelled' && status !== 'delivered' && (
            <div className="pt-4 border-t border-zinc-800">
              {!showCancelConfirm ? (
                <button
                  onClick={() => setShowCancelConfirm(true)}
                  className="w-full px-4 py-2 bg-red-600/20 text-red-400 border border-red-600/30 rounded-lg hover:bg-red-600/30"
                >
                  Siparişi İptal Et
                </button>
              ) : (
                <div className="space-y-3 bg-red-900/20 p-4 rounded-lg border border-red-600/30">
                  <p className="text-red-400 text-sm">Siparişi iptal etmek istediğinize emin misiniz? Stok otomatik olarak iade edilecektir.</p>
                  <input
                    type="text"
                    placeholder="İptal sebebi (opsiyonel)"
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    className="w-full px-4 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-white focus:outline-none"
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={() => setShowCancelConfirm(false)}
                      className="flex-1 px-4 py-2 bg-zinc-700 text-white rounded-lg hover:bg-zinc-600"
                    >
                      Vazgeç
                    </button>
                    <button
                      onClick={handleCancelOrder}
                      disabled={isUpdating}
                      className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50"
                    >
                      İptal Et
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function UserDetailModal({ user, onClose }: { user: User; onClose: () => void }) {
  const [stats, setStats] = useState<{
    totalOrders: number;
    totalSpent: number;
    lastOrderDate: string | null;
    products: string[];
  } | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/admin/users/${user.id}/stats`, { credentials: 'include' })
      .then(res => res.json())
      .then(data => {
        setStats(data);
        setIsLoading(false);
      })
      .catch(() => setIsLoading(false));
  }, [user.id]);

  return (
    <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl w-full max-w-lg">
        <div className="flex items-center justify-between p-6 border-b border-zinc-800">
          <h3 className="text-xl font-semibold text-white">Kullanıcı Detayı</h3>
          <button onClick={onClose} className="p-2 hover:bg-zinc-800 rounded-lg text-zinc-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>
        
        <div className="p-6 space-y-4">
          <div className="flex items-center gap-4 mb-6">
            <div className="w-16 h-16 rounded-full bg-zinc-700 flex items-center justify-center text-white text-2xl font-bold">
              {user.firstName?.charAt(0) || user.email.charAt(0).toUpperCase()}
            </div>
            <div>
              <p className="text-xl font-semibold text-white">{user.firstName} {user.lastName}</p>
              <p className="text-zinc-400">{user.email}</p>
            </div>
          </div>
          
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-sm text-zinc-500">Telefon</p>
              <p className="text-white">{user.phone || '-'}</p>
            </div>
            <div>
              <p className="text-sm text-zinc-500">Kayıt Tarihi</p>
              <p className="text-white">{new Date(user.createdAt).toLocaleDateString('tr-TR')}</p>
            </div>
          </div>

          {/* Order Stats */}
          {isLoading ? (
            <div className="text-center py-4 text-zinc-400">Yükleniyor...</div>
          ) : stats && (
            <div className="pt-4 border-t border-zinc-800 space-y-4">
              <div className="grid grid-cols-3 gap-4">
                <div className="bg-zinc-800 rounded-lg p-3 text-center">
                  <p className="text-2xl font-bold text-white">{stats.totalOrders}</p>
                  <p className="text-xs text-zinc-400">Toplam Sipariş</p>
                </div>
                <div className="bg-zinc-800 rounded-lg p-3 text-center">
                  <p className="text-2xl font-bold text-green-400">{stats.totalSpent.toFixed(2)}₺</p>
                  <p className="text-xs text-zinc-400">Toplam Harcama</p>
                </div>
                <div className="bg-zinc-800 rounded-lg p-3 text-center">
                  <p className="text-sm font-medium text-white">
                    {stats.lastOrderDate ? new Date(stats.lastOrderDate).toLocaleDateString('tr-TR') : '-'}
                  </p>
                  <p className="text-xs text-zinc-400">Son Sipariş</p>
                </div>
              </div>

              {stats.products.length > 0 && (
                <div>
                  <p className="text-sm text-zinc-500 mb-2">Satın Alınan Ürünler</p>
                  <div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto">
                    {stats.products.map((product, index) => (
                      <span key={index} className="px-2 py-1 bg-zinc-800 text-zinc-300 text-xs rounded-full">
                        {product}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function WooCommercePanel() {
  const queryClient = useQueryClient();
  const [siteUrl, setSiteUrl] = useState('');
  const [consumerKey, setConsumerKey] = useState('');
  const [consumerSecret, setConsumerSecret] = useState('');
  const [testResult, setTestResult] = useState<{ success: boolean; message: string; productCount?: number; categoryCount?: number } | null>(null);
  const [testing, setTesting] = useState(false);
  const [importing, setImporting] = useState(false);

  const { data: settings, isLoading: settingsLoading } = useQuery<WooSettings | null>({
    queryKey: ['admin', 'woocommerce', 'settings'],
    queryFn: async () => {
      const res = await fetch('/api/admin/woocommerce/settings');
      return res.json();
    },
  });

  const { data: logs = [], refetch: refetchLogs } = useQuery<WooSyncLog[]>({
    queryKey: ['admin', 'woocommerce', 'logs'],
    queryFn: async () => {
      const res = await fetch('/api/admin/woocommerce/logs');
      return res.json();
    },
    refetchInterval: importing ? 3000 : false,
  });

  useEffect(() => {
    if (settings) {
      setSiteUrl(settings.siteUrl);
      setConsumerKey(settings.consumerKey);
    }
  }, [settings]);

  useEffect(() => {
    const runningLog = logs.find(l => l.status === 'running');
    if (runningLog) {
      setImporting(true);
    } else {
      setImporting(false);
    }
  }, [logs]);

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/admin/woocommerce/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ siteUrl, consumerKey, consumerSecret }),
      });
      const data = await res.json();
      setTestResult(data);
    } catch (error) {
      setTestResult({ success: false, message: 'Bağlantı hatası' });
    } finally {
      setTesting(false);
    }
  };

  const handleSaveSettings = async () => {
    try {
      const res = await fetch('/api/admin/woocommerce/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ siteUrl, consumerKey, consumerSecret, isActive: true }),
      });
      if (res.ok) {
        queryClient.invalidateQueries({ queryKey: ['admin', 'woocommerce', 'settings'] });
        setTestResult({ success: true, message: 'Ayarlar kaydedildi!' });
      }
    } catch (error) {
      setTestResult({ success: false, message: 'Kayıt hatası' });
    }
  };

  const handleImport = async () => {
    setImporting(true);
    try {
      const res = await fetch('/api/admin/woocommerce/import', {
        method: 'POST',
      });
      if (res.ok) {
        refetchLogs();
      }
    } catch (error) {
      setImporting(false);
    }
  };

  const runningLog = logs.find(l => l.status === 'running');
  const lastCompletedLog = logs.find(l => l.status === 'completed' || l.status === 'failed');

  return (
    <div className="space-y-6">
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center">
            <Link2 className="w-5 h-5 text-white" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-white">WooCommerce Entegrasyonu</h3>
            <p className="text-sm text-zinc-400">Mevcut WooCommerce sitenizden ürünleri içe aktarın</p>
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-zinc-400 mb-2">Site URL</label>
            <input
              type="text"
              value={siteUrl}
              onChange={(e) => setSiteUrl(e.target.value)}
              placeholder="https://yoursite.com"
              className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-lg text-white focus:outline-none focus:border-zinc-500"
              data-testid="input-woo-site-url"
            />
          </div>
          
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-zinc-400 mb-2">Consumer Key</label>
              <input
                type="text"
                value={consumerKey}
                onChange={(e) => setConsumerKey(e.target.value)}
                placeholder="ck_xxxxxxxxxxxxxxxx"
                className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-lg text-white focus:outline-none focus:border-zinc-500"
                data-testid="input-woo-consumer-key"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-zinc-400 mb-2">Consumer Secret</label>
              <input
                type="password"
                value={consumerSecret}
                onChange={(e) => setConsumerSecret(e.target.value)}
                placeholder="cs_xxxxxxxxxxxxxxxx"
                className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-lg text-white focus:outline-none focus:border-zinc-500"
                data-testid="input-woo-consumer-secret"
              />
            </div>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              onClick={handleTestConnection}
              disabled={testing || !siteUrl || !consumerKey || !consumerSecret}
              className="flex items-center gap-2 px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-white rounded-lg transition-colors disabled:opacity-50"
              data-testid="button-test-connection"
            >
              {testing ? <Loader2 className="w-4 h-4 animate-spin" /> : <ExternalLink className="w-4 h-4" />}
              Bağlantıyı Test Et
            </button>
            <button
              onClick={handleSaveSettings}
              disabled={!siteUrl || !consumerKey || !consumerSecret}
              className="flex items-center gap-2 px-4 py-2 bg-white text-black hover:bg-zinc-200 rounded-lg font-medium transition-colors disabled:opacity-50"
              data-testid="button-save-settings"
            >
              Ayarları Kaydet
            </button>
          </div>

          {testResult && (
            <div className={`flex items-start gap-3 p-4 rounded-lg ${testResult.success ? 'bg-green-500/10 border border-green-500/20' : 'bg-red-500/10 border border-red-500/20'}`}>
              {testResult.success ? (
                <CheckCircle2 className="w-5 h-5 text-green-400 shrink-0" />
              ) : (
                <XCircle className="w-5 h-5 text-red-400 shrink-0" />
              )}
              <div>
                <p className={`font-medium ${testResult.success ? 'text-green-400' : 'text-red-400'}`}>
                  {testResult.message}
                </p>
                {testResult.productCount !== undefined && (
                  <p className="text-sm text-zinc-400 mt-1">
                    {testResult.productCount} ürün, {testResult.categoryCount} kategori bulundu
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {settings && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-green-500 to-emerald-600 flex items-center justify-center">
                <RefreshCw className="w-5 h-5 text-white" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-white">Ürünleri İçe Aktar</h3>
                <p className="text-sm text-zinc-400">
                  {settings.lastSync 
                    ? `Son senkronizasyon: ${new Date(settings.lastSync).toLocaleString('tr-TR')}`
                    : 'Henüz senkronize edilmedi'}
                </p>
              </div>
            </div>
            <button
              onClick={handleImport}
              disabled={importing}
              className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700 text-white rounded-lg font-medium transition-all disabled:opacity-50"
              data-testid="button-import-products"
            >
              {importing ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  İçe Aktarılıyor...
                </>
              ) : (
                <>
                  <Package className="w-5 h-5" />
                  Tüm Ürünleri İçe Aktar
                </>
              )}
            </button>
          </div>

          {runningLog && (
            <div className="bg-blue-500/10 border border-blue-500/20 rounded-lg p-4 mb-4">
              <div className="flex items-center gap-3">
                <Loader2 className="w-5 h-5 text-blue-400 animate-spin" />
                <div>
                  <p className="font-medium text-blue-400">İçe aktarma devam ediyor...</p>
                  <p className="text-sm text-zinc-400 mt-1">
                    {runningLog.productsImported} ürün, {runningLog.categoriesImported} kategori, {runningLog.imagesDownloaded} resim
                  </p>
                </div>
              </div>
            </div>
          )}

          {logs.length > 0 && (
            <div className="mt-6">
              <h4 className="text-sm font-medium text-zinc-400 mb-3">Son İşlemler</h4>
              <div className="space-y-2">
                {logs.slice(0, 5).map((log) => (
                  <div key={log.id} className="flex items-center justify-between p-3 bg-zinc-800/50 rounded-lg">
                    <div className="flex items-center gap-3">
                      {log.status === 'completed' && <CheckCircle2 className="w-4 h-4 text-green-400" />}
                      {log.status === 'failed' && <XCircle className="w-4 h-4 text-red-400" />}
                      {log.status === 'running' && <Loader2 className="w-4 h-4 text-blue-400 animate-spin" />}
                      <div>
                        <p className="text-sm text-white">
                          {log.productsImported} ürün, {log.categoriesImported} kategori
                        </p>
                        <p className="text-xs text-zinc-500">
                          {new Date(log.startedAt).toLocaleString('tr-TR')}
                        </p>
                      </div>
                    </div>
                    <span className={`text-xs px-2 py-1 rounded ${
                      log.status === 'completed' ? 'bg-green-500/20 text-green-400' :
                      log.status === 'failed' ? 'bg-red-500/20 text-red-400' :
                      'bg-blue-500/20 text-blue-400'
                    }`}>
                      {log.status === 'completed' ? 'Tamamlandı' : log.status === 'failed' ? 'Başarısız' : 'Devam Ediyor'}
                    </span>
                  </div>
                ))}
              </div>

              {lastCompletedLog && lastCompletedLog.errors.length > 0 && (
                <div className="mt-4 p-4 bg-yellow-500/10 border border-yellow-500/20 rounded-lg">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-medium text-yellow-400">Bazı hatalar oluştu ({lastCompletedLog.errors.length})</p>
                      <ul className="mt-2 text-xs text-zinc-400 space-y-1">
                        {lastCompletedLog.errors.slice(0, 3).map((err, i) => (
                          <li key={i}>{err}</li>
                        ))}
                        {lastCompletedLog.errors.length > 3 && (
                          <li className="text-zinc-500">... ve {lastCompletedLog.errors.length - 3} hata daha</li>
                        )}
                      </ul>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-6">
        <h4 className="font-medium text-white mb-4">WooCommerce API Anahtarı Nasıl Alınır?</h4>
        <ol className="space-y-2 text-sm text-zinc-400">
          <li className="flex items-start gap-2">
            <span className="w-5 h-5 rounded-full bg-zinc-800 flex items-center justify-center text-xs shrink-0">1</span>
            <span>WooCommerce yönetim panelinize gidin</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="w-5 h-5 rounded-full bg-zinc-800 flex items-center justify-center text-xs shrink-0">2</span>
            <span>WooCommerce → Ayarlar → Gelişmiş → REST API bölümüne gidin</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="w-5 h-5 rounded-full bg-zinc-800 flex items-center justify-center text-xs shrink-0">3</span>
            <span>"Anahtar Ekle" butonuna tıklayın</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="w-5 h-5 rounded-full bg-zinc-800 flex items-center justify-center text-xs shrink-0">4</span>
            <span>İzin olarak "Okuma" seçin ve oluşturun</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="w-5 h-5 rounded-full bg-zinc-800 flex items-center justify-center text-xs shrink-0">5</span>
            <span>Consumer Key ve Consumer Secret değerlerini kopyalayın</span>
          </li>
        </ol>
      </div>
    </div>
  );
}

function AnalyticsPanel() {
  const [period, setPeriod] = useState<'day' | 'week' | 'month' | 'year'>('month');

  const fmt = (n: number) => new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(n);
  const fmtPrice = (n: number) => '₺' + new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);

  const { data: kpi, isLoading: kpiLoading } = useQuery({
    queryKey: ['admin-analytics-kpi'],
    queryFn: async () => {
      const res = await fetch('/api/admin/analytics/kpi', { credentials: 'include' });
      return res.json();
    },
    refetchInterval: 60000,
  });

  const { data: salesData, isLoading: salesLoading } = useQuery({
    queryKey: ['admin-sales', period],
    queryFn: async () => {
      const res = await fetch(`/api/admin/analytics/sales?period=${period}`, { credentials: 'include' });
      return res.json();
    },
  });

  const { data: bestSellers, isLoading: bestSellersLoading } = useQuery({
    queryKey: ['admin-best-sellers'],
    queryFn: async () => {
      const res = await fetch('/api/admin/analytics/best-sellers?limit=8', { credentials: 'include' });
      return res.json();
    },
  });

  const { data: statusBreakdown } = useQuery({
    queryKey: ['admin-status-breakdown'],
    queryFn: async () => {
      const res = await fetch('/api/admin/analytics/status-breakdown', { credentials: 'include' });
      return res.json();
    },
  });

  const { data: countryBreakdown } = useQuery({
    queryKey: ['admin-country-breakdown'],
    queryFn: async () => {
      const res = await fetch('/api/admin/analytics/country-breakdown', { credentials: 'include' });
      return res.json();
    },
  });

  const STATUS_META: Record<string, { label: string; color: string }> = {
    confirmed:  { label: 'Yeni Sipariş',  color: '#f97316' },
    pending:    { label: 'Beklemede',     color: '#f59e0b' },
    processing: { label: 'İşleniyor',    color: '#3b82f6' },
    shipped:    { label: 'Kargoda',      color: '#a855f7' },
    completed:  { label: 'Tamamlandı',   color: '#10b981' },
    cancelled:  { label: 'İptal',        color: '#ef4444' },
  };

  const totalOrders = (statusBreakdown || []).reduce((s: number, r: any) => s + r.count, 0);
  const maxBestRevenue = bestSellers?.length > 0 ? Math.max(...bestSellers.map((b: any) => b.revenue)) : 1;
  const maxSalesRev = salesData?.revenue?.length > 0 ? Math.max(...salesData.revenue, 1) : 1;
  const chartHeight = 180;

  const KpiCard = ({ icon: Icon, iconClass, label, value, sub, change, loading }: {
    icon: any; iconClass: string; label: string; value: string; sub?: string; change?: number; loading?: boolean;
  }) => (
    <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5">
      <div className="flex items-start justify-between mb-4">
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${iconClass}`}>
          <Icon className="w-5 h-5" />
        </div>
        {change !== undefined && (
          <div className={`flex items-center gap-1 text-xs font-semibold px-2 py-1 rounded-full ${change >= 0 ? 'bg-emerald-500/10 text-emerald-400' : 'bg-red-500/10 text-red-400'}`}>
            {change >= 0 ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
            {Math.abs(change).toFixed(1)}%
          </div>
        )}
      </div>
      {loading ? (
        <div className="h-8 w-24 bg-zinc-800 rounded animate-pulse" />
      ) : (
        <p className="text-2xl font-bold text-white tracking-tight">{value}</p>
      )}
      <p className="text-xs text-zinc-500 mt-1">{label}</p>
      {sub && <p className="text-xs text-zinc-600 mt-0.5">{sub}</p>}
    </div>
  );

  return (
    <div className="space-y-6">

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          icon={DollarSign} iconClass="bg-emerald-500/10 text-emerald-400"
          label="Bu ay gelir" sub={kpi ? `Geçen ay: ${fmtPrice(kpi.lastMonth?.revenue || 0)}` : undefined}
          value={kpi ? fmtPrice(kpi.thisMonth?.revenue || 0) : '—'}
          change={kpi?.changes?.revenue}
          loading={kpiLoading}
        />
        <KpiCard
          icon={ShoppingBag} iconClass="bg-blue-500/10 text-blue-400"
          label="Bu ay sipariş" sub={kpi ? `Geçen ay: ${kpi.lastMonth?.orders || 0} sipariş` : undefined}
          value={kpi ? fmt(kpi.thisMonth?.orders || 0) : '—'}
          change={kpi?.changes?.orders}
          loading={kpiLoading}
        />
        <KpiCard
          icon={TrendingUp} iconClass="bg-purple-500/10 text-purple-400"
          label="Ortalama sepet" sub={kpi ? `Geçen ay: ${fmtPrice(kpi.lastMonth?.avgOrder || 0)}` : undefined}
          value={kpi ? fmtPrice(kpi.thisMonth?.avgOrder || 0) : '—'}
          change={kpi?.changes?.avgOrder}
          loading={kpiLoading}
        />
        <KpiCard
          icon={UserPlus} iconClass="bg-orange-500/10 text-orange-400"
          label="Yeni müşteri" sub={kpi ? `İptal oranı: %${(kpi.thisMonth?.cancelRate || 0).toFixed(1)}` : undefined}
          value={kpi ? fmt(kpi.thisMonth?.newCustomers || 0) : '—'}
          loading={kpiLoading}
        />
      </div>

      {/* Sales Chart */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h3 className="text-base font-semibold text-white">Satış Grafiği</h3>
            <p className="text-xs text-zinc-500 mt-0.5">Gelir ve sipariş dağılımı</p>
          </div>
          <div className="flex bg-zinc-800 rounded-lg p-0.5 gap-0.5">
            {(['day', 'week', 'month', 'year'] as const).map((p) => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${period === p ? 'bg-white text-black shadow' : 'text-zinc-400 hover:text-white'}`}
              >
                {p === 'day' ? '24 Saat' : p === 'week' ? 'Hafta' : p === 'month' ? '30 Gün' : 'Yıl'}
              </button>
            ))}
          </div>
        </div>

        {salesLoading ? (
          <div className="flex items-center justify-center" style={{ height: chartHeight + 40 }}>
            <Loader2 className="w-6 h-6 animate-spin text-zinc-600" />
          </div>
        ) : salesData?.labels?.length > 0 ? (
          <div>
            <div className="relative" style={{ height: chartHeight }}>
              {[0, 25, 50, 75, 100].map(pct => (
                <div key={pct} className="absolute w-full border-t border-zinc-800/60" style={{ bottom: `${pct}%` }}>
                  {pct > 0 && (
                    <span className="absolute right-0 -translate-y-1/2 text-[10px] text-zinc-600 pr-1 select-none">
                      {fmtPrice((maxSalesRev * pct) / 100)}
                    </span>
                  )}
                </div>
              ))}
              <div className="absolute inset-0 flex items-end gap-1 pr-14">
                {salesData.revenue.map((rev: number, i: number) => {
                  const h = maxSalesRev > 0 ? Math.max((rev / maxSalesRev) * 100, rev > 0 ? 2 : 0) : 0;
                  const isLast = i === salesData.revenue.length - 1;
                  return (
                    <div key={i} className="flex-1 flex flex-col items-center justify-end group relative" style={{ height: '100%' }}>
                      <div
                        className={`w-full rounded-t-md transition-all duration-300 cursor-default ${isLast ? 'bg-white' : 'bg-zinc-700 group-hover:bg-zinc-500'}`}
                        style={{ height: `${h}%`, minHeight: rev > 0 ? '4px' : '0' }}
                      >
                        <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover:flex flex-col items-center bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 shadow-xl z-20 pointer-events-none whitespace-nowrap">
                          <span className="text-white text-xs font-semibold">{fmtPrice(rev)}</span>
                          <span className="text-zinc-400 text-[10px]">{salesData.orders?.[i] || 0} sipariş</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="flex gap-1 mt-2 pr-14">
              {salesData.labels.map((label: string, i: number) => (
                <div key={i} className="flex-1 text-center">
                  <span className="text-[9px] text-zinc-600 block truncate">{label}</span>
                </div>
              ))}
            </div>
            <div className="flex items-center gap-6 mt-4 pt-4 border-t border-zinc-800">
              <div>
                <p className="text-xs text-zinc-500">Toplam Gelir</p>
                <p className="text-sm font-semibold text-white">{fmtPrice(salesData.revenue.reduce((a: number, b: number) => a + b, 0))}</p>
              </div>
              <div>
                <p className="text-xs text-zinc-500">Toplam Sipariş</p>
                <p className="text-sm font-semibold text-white">{fmt(salesData.orders?.reduce((a: number, b: number) => a + b, 0) || 0)}</p>
              </div>
              <div>
                <p className="text-xs text-zinc-500">Ort. Sipariş Değeri</p>
                <p className="text-sm font-semibold text-white">
                  {(salesData.orders?.reduce((a: number, b: number) => a + b, 0) || 0) > 0
                    ? fmtPrice(salesData.revenue.reduce((a: number, b: number) => a + b, 0) / salesData.orders.reduce((a: number, b: number) => a + b, 0))
                    : '—'}
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-center text-zinc-500 text-sm" style={{ height: chartHeight }}>
            Bu dönem için veri bulunamadı
          </div>
        )}
      </div>

      {/* Best sellers + Status breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">

        {/* Best sellers */}
        <div className="lg:col-span-3 bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800">
            <div>
              <h3 className="text-sm font-semibold text-white">En Çok Satan Ürünler</h3>
              <p className="text-xs text-zinc-500 mt-0.5">Tüm zamanlar, satış adedine göre</p>
            </div>
            <Award className="w-4 h-4 text-yellow-500" />
          </div>
          <div className="divide-y divide-zinc-800/60">
            {bestSellersLoading ? (
              <div className="p-8 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-zinc-600" /></div>
            ) : bestSellers?.filter((b: any) => b.totalSold > 0).length > 0 ? (
              bestSellers.filter((b: any) => b.totalSold > 0).map((item: any, index: number) => {
                const barPct = maxBestRevenue > 0 ? (item.revenue / maxBestRevenue) * 100 : 0;
                const rankColors = ['text-yellow-400', 'text-zinc-300', 'text-amber-600'];
                return (
                  <div key={item.product.id} className="flex items-center gap-3 px-6 py-3 hover:bg-zinc-800/40 transition-colors">
                    <span className={`w-5 text-xs font-bold text-center flex-shrink-0 ${rankColors[index] || 'text-zinc-600'}`}>
                      {index + 1}
                    </span>
                    <div className="w-10 h-10 rounded-lg overflow-hidden bg-zinc-800 flex-shrink-0">
                      {item.product.images?.[0]
                        ? <img src={item.product.images[0]} alt="" className="w-full h-full object-cover" />
                        : <div className="w-full h-full flex items-center justify-center"><Package className="w-4 h-4 text-zinc-600" /></div>
                      }
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-white truncate">{item.product.name}</p>
                      <div className="flex items-center gap-2 mt-1">
                        <div className="flex-1 bg-zinc-800 rounded-full h-1">
                          <div className="bg-white h-1 rounded-full transition-all" style={{ width: `${barPct}%` }} />
                        </div>
                        <span className="text-[10px] text-zinc-500 whitespace-nowrap">{item.totalSold} adet</span>
                      </div>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <p className="text-sm font-semibold text-white">{fmtPrice(item.revenue)}</p>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="p-8 text-center text-zinc-500 text-sm">Henüz satış verisi yok</div>
            )}
          </div>
        </div>

        {/* Status breakdown */}
        <div className="lg:col-span-2 bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800">
            <div>
              <h3 className="text-sm font-semibold text-white">Sipariş Dağılımı</h3>
              <p className="text-xs text-zinc-500 mt-0.5">Duruma göre tüm zamanlar</p>
            </div>
            <BarChart3 className="w-4 h-4 text-zinc-500" />
          </div>

          {statusBreakdown?.length > 0 && (
            <div className="flex justify-center py-6">
              <div className="relative w-32 h-32">
                <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                  {(() => {
                    let offset = 0;
                    return (statusBreakdown || []).map((r: any) => {
                      const pct = totalOrders > 0 ? (r.count / totalOrders) * 100 : 0;
                      const color = STATUS_META[r.status]?.color || '#71717a';
                      const el = (
                        <circle
                          key={r.status}
                          cx="50" cy="50" r="15.9"
                          fill="none"
                          stroke={color}
                          strokeWidth="31.8"
                          strokeDasharray={`${pct} ${100 - pct}`}
                          strokeDashoffset={-offset}
                        />
                      );
                      offset += pct;
                      return el;
                    });
                  })()}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <p className="text-xl font-bold text-white">{totalOrders}</p>
                  <p className="text-[10px] text-zinc-500">sipariş</p>
                </div>
              </div>
            </div>
          )}

          <div className="px-4 pb-4 space-y-2.5">
            {(statusBreakdown || []).map((r: any) => {
              const meta = STATUS_META[r.status] || { label: r.status, color: '#71717a' };
              const pct = totalOrders > 0 ? (r.count / totalOrders) * 100 : 0;
              return (
                <div key={r.status} className="flex items-center gap-3">
                  <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: meta.color }} />
                  <span className="text-xs text-zinc-400 flex-1">{meta.label}</span>
                  <span className="text-xs font-semibold text-white">{r.count}</span>
                  <span className="text-[10px] text-zinc-600 w-8 text-right">{pct.toFixed(0)}%</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Country breakdown */}
      {countryBreakdown?.length > 0 && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800">
            <div>
              <h3 className="text-sm font-semibold text-white">Ülke Bazında Gelir</h3>
              <p className="text-xs text-zinc-500 mt-0.5">İptal edilen siparişler hariç</p>
            </div>
            <Globe className="w-4 h-4 text-zinc-500" />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-zinc-800">
                  <th className="text-left px-6 py-3 text-[10px] font-semibold text-zinc-500 uppercase tracking-wider">Ülke</th>
                  <th className="text-right px-6 py-3 text-[10px] font-semibold text-zinc-500 uppercase tracking-wider">Sipariş</th>
                  <th className="text-right px-6 py-3 text-[10px] font-semibold text-zinc-500 uppercase tracking-wider">Gelir</th>
                  <th className="text-right px-6 py-3 text-[10px] font-semibold text-zinc-500 uppercase tracking-wider">Pay</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60">
                {countryBreakdown.map((row: any) => {
                  const totalRevenue = countryBreakdown.reduce((s: number, r: any) => s + r.revenue, 0);
                  const share = totalRevenue > 0 ? (row.revenue / totalRevenue) * 100 : 0;
                  return (
                    <tr key={row.country} className="hover:bg-zinc-800/30 transition-colors">
                      <td className="px-6 py-3">
                        <div className="flex items-center gap-3">
                          <Globe className="w-3.5 h-3.5 text-zinc-500 flex-shrink-0" />
                          <span className="text-sm text-white">{row.country}</span>
                        </div>
                      </td>
                      <td className="px-6 py-3 text-right text-sm text-zinc-300">{row.count}</td>
                      <td className="px-6 py-3 text-right text-sm font-semibold text-white">{fmtPrice(row.revenue)}</td>
                      <td className="px-6 py-3 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <div className="w-16 bg-zinc-800 rounded-full h-1">
                            <div className="bg-zinc-400 h-1 rounded-full" style={{ width: `${share}%` }} />
                          </div>
                          <span className="text-xs text-zinc-500 w-8 text-right">{share.toFixed(0)}%</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}


function influencerAvatarColor(name: string) {
  const palette = ['bg-purple-600','bg-pink-600','bg-violet-600','bg-indigo-600','bg-blue-600','bg-fuchsia-600'];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return palette[Math.abs(hash) % palette.length];
}

function influencerInitials(name: string) {
  return name.split(' ').map(p => p[0]).join('').toUpperCase().slice(0, 2);
}

function InfluencerDetailView({ couponId, onBack, onPay }: { couponId: string; onBack: () => void; onPay: (id: string) => void }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [adjustingId, setAdjustingId] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['influencer-detail', couponId],
    queryFn: async () => {
      const res = await fetch(`/api/admin/influencer/${couponId}/detail`, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch');
      return res.json();
    },
  });

  const adjustCommissionMutation = useMutation({
    mutationFn: async ({ amount }: { amount: number }) => {
      const res = await fetch(`/api/admin/influencer-coupons/${couponId}/adjust-commission`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ amount }),
      });
      if (!res.ok) throw new Error('Komisyon düzeltilemedi');
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['influencer-detail', couponId] });
      queryClient.invalidateQueries({ queryKey: ['admin-influencer-coupons'] });
      setAdjustingId(null);
      const fp2 = (v: number) =>
        new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: 0 }).format(v);
      toast({
        title: 'Komisyon düzeltildi',
        description: `${fp2(parseFloat(data.previous))} → ${fp2(parseFloat(data.current))} (−${fp2(parseFloat(data.previous) - parseFloat(data.current))})`,
      });
    },
    onError: (err: any) => {
      toast({
        title: 'Hata',
        description: err?.message || 'Komisyon düzeltilemedi',
        variant: 'destructive',
      });
      setAdjustingId(null);
    },
  });

  const fp = (val: string | number) =>
    new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: 0 }).format(Number(val) || 0);

  const STATUS_CFG: Record<string, { label: string; cls: string }> = {
    pending:    { label: 'Bekliyor',    cls: 'bg-amber-500/20 text-amber-400' },
    confirmed:  { label: 'Onaylandı',  cls: 'bg-orange-500/20 text-orange-400' },
    processing: { label: 'Hazırlanıyor', cls: 'bg-blue-500/20 text-blue-400' },
    shipped:    { label: 'Kargoda',    cls: 'bg-purple-500/20 text-purple-400' },
    completed:  { label: 'Tamamlandı', cls: 'bg-emerald-500/20 text-emerald-400' },
    cancelled:  { label: 'İptal',      cls: 'bg-red-500/20 text-red-400' },
  };

  if (isLoading) return (
    <div className="flex justify-center items-center py-32">
      <Loader2 className="w-8 h-8 animate-spin text-zinc-500" />
    </div>
  );
  if (!data) return null;

  const { influencer, monthlyData, redemptions, paymentHistory, totals } = data;
  const displayName = influencer.influencerName || influencer.code;
  const avatarBg = influencerAvatarColor(displayName);
  const initials = influencerInitials(displayName);
  const pendingAmt = parseFloat(influencer.totalCommissionEarned || '0');
  const totalPaid = paymentHistory.reduce((s: number, p: any) => s + parseFloat(p.amount || '0'), 0);

  const commissionLabel =
    influencer.commissionType === 'percentage' ? `%${influencer.commissionValue} komisyon`
    : influencer.commissionType === 'per_use'  ? `${fp(influencer.commissionValue)}/kullanım`
    : fp(influencer.commissionValue);

  const discountLabel = influencer.discountType === 'percentage'
    ? `%${influencer.discountValue} müşteri indirimi`
    : `${fp(influencer.discountValue)} indirim`;

  const chartMonths = [...monthlyData].sort((a: any, b: any) => a.month.localeCompare(b.month)).slice(-12);
  const maxRev = Math.max(...chartMonths.map((m: any) => m.revenue), 1);

  return (
    <div className="space-y-6">

      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm">
        <button onClick={onBack} className="flex items-center gap-1.5 text-zinc-400 hover:text-white transition-colors">
          <ChevronLeft className="w-4 h-4" />
          Influencer Listesi
        </button>
        <span className="text-zinc-700">/</span>
        <span className="text-white font-medium">{displayName}</span>
      </div>

      {/* Profile card */}
      <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl overflow-hidden">
        <div className="h-1.5 bg-gradient-to-r from-purple-600 via-pink-500 to-violet-600" />
        <div className="p-6 flex flex-col sm:flex-row items-start gap-5">
          {/* Avatar */}
          <div className={`w-16 h-16 rounded-2xl ${avatarBg} flex items-center justify-center text-white font-bold text-xl shrink-0`}>
            {initials}
          </div>
          {/* Info */}
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <h2 className="text-xl font-bold text-white">{displayName}</h2>
              <span className={`px-2 py-0.5 text-xs rounded-full font-medium ${influencer.isActive ? 'bg-green-500/20 text-green-400' : 'bg-zinc-700 text-zinc-500'}`}>
                {influencer.isActive ? 'Aktif' : 'Pasif'}
              </span>
            </div>
            {influencer.influencerInstagram && (
              <a
                href={`https://instagram.com/${influencer.influencerInstagram.replace('@','')}`}
                target="_blank" rel="noopener noreferrer"
                className="text-sm text-purple-400 hover:text-purple-300 transition-colors inline-flex items-center gap-1 mb-3"
              >
                <span className="text-xs opacity-70">@</span>{influencer.influencerInstagram.replace('@','')}
              </a>
            )}
            <div className="flex flex-wrap gap-2 mt-1">
              <span className="font-mono text-xs bg-zinc-800 border border-zinc-700 px-3 py-1 rounded-lg text-white">{influencer.code}</span>
              <span className="text-xs bg-blue-500/10 border border-blue-500/20 text-blue-400 px-3 py-1 rounded-lg">{discountLabel}</span>
              <span className="text-xs bg-yellow-500/10 border border-yellow-500/20 text-yellow-400 px-3 py-1 rounded-lg">{commissionLabel}</span>
            </div>
          </div>
          {/* Pay button */}
          {pendingAmt > 0 && (
            <button
              onClick={() => onPay(influencer.id)}
              className="flex items-center gap-2 px-5 py-2.5 bg-yellow-400 hover:bg-yellow-300 text-black font-semibold text-sm rounded-xl transition-colors shrink-0"
            >
              <DollarSign className="w-4 h-4" />
              Komisyon Öde · {fp(pendingAmt)}
            </button>
          )}
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Toplam Sipariş', value: totals.totalOrders, color: 'text-white', icon: <ShoppingBag className="w-5 h-5 text-purple-400" /> },
          { label: 'Toplam Ciro', value: fp(totals.totalRevenue), color: 'text-green-400', icon: <TrendingUp className="w-5 h-5 text-green-400" /> },
          { label: 'Toplam Komisyon', value: fp(totals.totalCommissionAllTime), color: 'text-yellow-400', icon: <DollarSign className="w-5 h-5 text-yellow-400" /> },
          { label: 'Toplam Ödenen', value: fp(totalPaid), color: 'text-blue-400', icon: <CheckCircle2 className="w-5 h-5 text-blue-400" /> },
        ].map(card => (
          <div key={card.label} className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-5">
            <div className="flex items-center gap-2 mb-3">{card.icon}<span className="text-xs text-zinc-400">{card.label}</span></div>
            <p className={`text-2xl font-bold ${card.color}`}>{card.value}</p>
          </div>
        ))}
      </div>

      {/* Monthly performance */}
      {chartMonths.length > 0 && (
        <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl overflow-hidden">
          <div className="p-6 border-b border-zinc-800 flex items-center justify-between">
            <h3 className="text-base font-semibold text-white">Aylık Performans</h3>
            <div className="flex items-center gap-4 text-xs text-zinc-500">
              <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-purple-600 inline-block" />Ciro</span>
              <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-yellow-500 inline-block" />Komisyon</span>
            </div>
          </div>
          {/* SVG chart */}
          <div className="px-6 pt-6 pb-2">
            <svg viewBox={`0 0 ${chartMonths.length * 60} 140`} className="w-full overflow-visible" style={{ height: 140 }}>
              {/* Grid lines */}
              {[0,25,50,75,100].map(pct => (
                <line key={pct} x1="0" y1={120 - pct * 1.1} x2={chartMonths.length * 60} y2={120 - pct * 1.1}
                  stroke="#27272a" strokeWidth="1" />
              ))}
              {chartMonths.map((m: any, i: number) => {
                const revH = Math.max((m.revenue / maxRev) * 110, 3);
                const comH = Math.max((m.commission / maxRev) * 110, 3);
                const x = i * 60 + 4;
                const [yr, mo] = m.month.split('-');
                const lbl = new Date(parseInt(yr), parseInt(mo) - 1).toLocaleDateString('tr-TR', { month: 'short' });
                return (
                  <g key={m.month} className="group">
                    {/* Revenue bar */}
                    <rect x={x} y={120 - revH} width={24} height={revH} rx="3" className="fill-purple-600 opacity-80 hover:opacity-100 transition-opacity" />
                    {/* Commission bar */}
                    <rect x={x + 26} y={120 - comH} width={24} height={comH} rx="3" className="fill-yellow-500 opacity-80 hover:opacity-100 transition-opacity" />
                    {/* Month label */}
                    <text x={x + 26} y={135} textAnchor="middle" fontSize="9" className="fill-zinc-500">{lbl}</text>
                    {/* Tooltip on hover */}
                    <title>{m.label}: Ciro {fp(m.revenue)} · Komisyon {fp(m.commission)} · {m.count} sipariş</title>
                  </g>
                );
              })}
            </svg>
          </div>
          {/* Monthly table */}
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-zinc-800/50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-zinc-400 uppercase tracking-wider">Ay</th>
                  <th className="px-6 py-3 text-center text-xs font-medium text-zinc-400 uppercase tracking-wider">Sipariş</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-zinc-400 uppercase tracking-wider">Ciro</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-zinc-400 uppercase tracking-wider">Komisyon</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60">
                {[...chartMonths].reverse().map((m: any) => (
                  <tr key={m.month} className="hover:bg-zinc-800/30 transition-colors">
                    <td className="px-6 py-3.5 text-sm font-medium text-white">{m.label}</td>
                    <td className="px-6 py-3.5 text-center">
                      <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-zinc-800 text-xs font-bold text-white">{m.count}</span>
                    </td>
                    <td className="px-6 py-3.5 text-sm text-green-400 text-right font-medium">{fp(m.revenue)}</td>
                    <td className="px-6 py-3.5 text-sm text-yellow-400 text-right font-medium">{fp(m.commission)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-zinc-800/40 border-t border-zinc-700">
                  <td className="px-6 py-4 text-sm font-bold text-white">Toplam</td>
                  <td className="px-6 py-4 text-center">
                    <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-zinc-700 text-xs font-bold text-white">{totals.totalOrders}</span>
                  </td>
                  <td className="px-6 py-4 text-sm font-bold text-green-400 text-right">{fp(totals.totalRevenue)}</td>
                  <td className="px-6 py-4 text-sm font-bold text-yellow-400 text-right">{fp(totals.totalCommissionAllTime)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* Redemptions */}
      <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl overflow-hidden">
        <div className="p-6 border-b border-zinc-800 flex items-center justify-between">
          <h3 className="text-base font-semibold text-white">Sipariş Geçmişi</h3>
          <span className="text-xs bg-zinc-800 text-zinc-400 px-3 py-1 rounded-full">{redemptions.length} sipariş</span>
        </div>
        {redemptions.length === 0 ? (
          <div className="p-12 text-center">
            <ShoppingBag className="w-10 h-10 text-zinc-700 mx-auto mb-3" />
            <p className="text-zinc-500 text-sm">Henüz bu kod kullanılmamış</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-zinc-800/50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-zinc-400 uppercase tracking-wider">Tarih</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-zinc-400 uppercase tracking-wider">Sipariş No</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-zinc-400 uppercase tracking-wider">Durum</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-zinc-400 uppercase tracking-wider">Tutar</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-zinc-400 uppercase tracking-wider">İndirim</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-zinc-400 uppercase tracking-wider">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60">
                {redemptions.map((r: any) => {
                  const sc = STATUS_CFG[r.orderStatus] || { label: r.orderStatus, cls: 'bg-zinc-700 text-zinc-400' };
                  const isCancelled = r.orderStatus === 'cancelled';

                  // Saved commissions are reversed automatically, never deduct them twice.
                  const orderCommission = Number(r.commissionAmount || 0);

                  const isAdjusting = adjustingId === r.id;

                  return (
                    <tr key={r.id} className="hover:bg-zinc-800/30 transition-colors">
                      <td className="px-6 py-3.5 text-sm text-zinc-400">
                        {new Date(r.createdAt).toLocaleDateString('tr-TR', { day:'numeric', month:'short', year:'numeric' })}
                      </td>
                      <td className="px-6 py-3.5 text-sm font-medium text-blue-400">#{r.orderNumber}</td>
                      <td className="px-6 py-3.5">
                        <span className={`px-2.5 py-0.5 text-xs rounded-full font-medium ${sc.cls}`}>{sc.label}</span>
                      </td>
                      <td className="px-6 py-3.5 text-sm text-white text-right font-medium">{fp(r.orderTotal || 0)}</td>
                      <td className="px-6 py-3.5 text-sm text-green-400 text-right">{fp(r.discountAmount || 0)}</td>
                      <td className="px-6 py-3.5 text-right">
                        {isCancelled && orderCommission > 0 ? (
                          isAdjusting ? (
                            <span className="inline-flex items-center gap-2">
                              <span className="text-xs text-zinc-400">{fp(orderCommission)} düşülecek</span>
                              <button
                                onClick={() => adjustCommissionMutation.mutate({ amount: orderCommission })}
                                disabled={adjustCommissionMutation.isPending}
                                className="px-2.5 py-1 bg-red-600 hover:bg-red-500 text-white text-xs font-medium rounded-lg transition-colors disabled:opacity-50"
                              >
                                {adjustCommissionMutation.isPending ? '...' : 'Onayla'}
                              </button>
                              <button
                                onClick={() => setAdjustingId(null)}
                                className="px-2.5 py-1 bg-zinc-700 hover:bg-zinc-600 text-zinc-300 text-xs rounded-lg transition-colors"
                              >
                                İptal
                              </button>
                            </span>
                          ) : (
                            <button
                              onClick={() => setAdjustingId(r.id)}
                              className="px-3 py-1.5 bg-red-600/20 hover:bg-red-600/40 border border-red-600/30 text-red-400 text-xs font-medium rounded-lg transition-colors"
                            >
                              Komisyon Düşür
                            </button>
                          )
                        ) : (
                          <span className="text-zinc-700 text-xs">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Payment history */}
      {paymentHistory.length > 0 && (
        <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl overflow-hidden">
          <div className="p-6 border-b border-zinc-800 flex items-center justify-between">
            <h3 className="text-base font-semibold text-white">Ödeme Geçmişi</h3>
            <span className="text-sm font-semibold text-green-400">{fp(totalPaid)} toplam ödendi</span>
          </div>
          <div className="p-6 space-y-3">
            {paymentHistory.map((p: any, idx: number) => (
              <div key={p.id} className="flex items-center gap-4">
                <div className="w-8 h-8 rounded-full bg-green-500/20 border border-green-500/30 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-4 h-4 text-green-400" />
                </div>
                <div className="flex-1 bg-zinc-800/50 rounded-xl px-4 py-3 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-green-400">{fp(p.amount)}</p>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      {new Date(p.paidAt).toLocaleDateString('tr-TR', { day:'numeric', month:'long', year:'numeric' })}
                    </p>
                  </div>
                  {p.note && <p className="text-xs text-zinc-400 ml-4">{p.note}</p>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function InfluencerPanel() {
  const queryClient = useQueryClient();
  const [influencerTab, setInfluencerTab] = useState<'general' | 'partner' | 'payments'>('general');
  const [showInfluencerModal, setShowInfluencerModal] = useState(false);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [editingInfluencer, setEditingInfluencer] = useState<any>(null);
  const [bulkText, setBulkText] = useState('');
  const [bulkError, setBulkError] = useState('');
  const [selectedInfluencer, setSelectedInfluencer] = useState<any>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const { data: influencers = [], isLoading: influencersLoading, isError: influencersErrorState, error: influencersError, refetch: refetchInfluencers } = useQuery({
    queryKey: ['admin-influencer-coupons'],
    queryFn: async () => {
      const res = await fetch('/api/admin/influencer-coupons', { credentials: 'include' });
      if (!res.ok) throw new Error('Influencer kodları alınamadı.');
      return res.json();
    },
  });

  const { data: analytics } = useQuery({
    queryKey: ['admin-influencer-analytics'],
    queryFn: async () => {
      const res = await fetch('/api/admin/influencer-analytics', { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch analytics');
      return res.json();
    },
  });

  const deleteInfluencerMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/admin/coupons/${id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Failed to delete influencer coupon');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-influencer-coupons'] });
      queryClient.invalidateQueries({ queryKey: ['admin-coupons'] });
    },
  });

  const saveInfluencerMutation = useMutation({
    mutationFn: async (influencer: any) => {
      const isEdit = !!influencer.id;
      const couponData = {
        code: influencer.code,
        discountType: influencer.discountType || 'percentage',
        discountValue: influencer.discountValue || '0',
        isActive: influencer.isActive,
        isInfluencerCode: true,
        influencerName: influencer.name,
        influencerInstagram: influencer.instagramHandle,
        commissionType: influencer.commissionType,
        commissionValue: influencer.commissionValue,
      };
      const res = await fetch(`/api/admin/coupons${isEdit ? `/${influencer.id}` : ''}`, {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(couponData),
      });
      if (!res.ok) throw new Error('Failed to save influencer coupon');
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-influencer-coupons'] });
      queryClient.invalidateQueries({ queryKey: ['admin-coupons'] });
      queryClient.invalidateQueries({ queryKey: ['admin-influencer-analytics'] });
      setShowInfluencerModal(false);
      setEditingInfluencer(null);
    },
  });

  const markInfluencerPaidMutation = useMutation({
    mutationFn: async ({ id }: { id: string; isPaid: boolean }) => {
      const res = await fetch(`/api/admin/influencer-coupons/${id}/pay`, {
        method: 'POST',
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Failed to update payment status');
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-influencer-coupons'] });
    },
  });

  const bulkAddMutation = useMutation({
    mutationFn: async (influencerList: any[]) => {
      const res = await fetch('/api/admin/influencer-coupons/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ influencers: influencerList }),
      });
      if (!res.ok) throw new Error('Failed to bulk add influencers');
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['admin-influencer-coupons'] });
      queryClient.invalidateQueries({ queryKey: ['admin-coupons'] });
      setShowBulkModal(false);
      setBulkText('');
      setBulkError('');
      alert(`${data.created?.length || 0} influencer eklendi, ${data.errors?.length || 0} hata oluştu`);
    },
  });

  const handleBulkAdd = () => {
    setBulkError('');
    const lines = bulkText.trim().split('\n').filter(l => l.trim());
    if (lines.length === 0) {
      setBulkError('Lütfen en az bir satır girin');
      return;
    }
    const parsedInfluencers = [];
    for (let i = 0; i < lines.length; i++) {
      const parts = lines[i].split(',').map(p => p.trim());
      if (parts.length < 2) {
        setBulkError(`Satır ${i + 1}: En az isim ve kod gerekli (İsim, Kod)`);
        return;
      }
      parsedInfluencers.push({
        name: parts[0],
        code: parts[1],
        instagram: parts[2] || '',
        customerDiscount: parts[3] ? parseInt(parts[3]) : 10,
        commissionPercent: parts[4] ? parseInt(parts[4]) : 5,
      });
    }
    bulkAddMutation.mutate(parsedInfluencers);
  };

  const fp = (price: string | number) =>
    new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: 0 }).format(Number(price) || 0);

  const totalPendingCount = influencers.filter((i: any) => parseFloat(i.totalCommissionEarned || '0') > 0).length;
  const totalPendingAmount = influencers.reduce((sum: number, i: any) => sum + parseFloat(i.totalCommissionEarned || '0'), 0);
  const totalRevenueDriven = analytics?.totals?.totalRevenue || 0;
  const totalUses = analytics?.totals?.totalRedemptions || influencers.reduce((s: number, i: any) => s + (i.usageCount || 0), 0);

  const filteredInfluencers = [...influencers]
    .filter((i: any) => !searchQuery ||
      (i.influencerName || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (i.code || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (i.influencerInstagram || '').toLowerCase().includes(searchQuery.toLowerCase())
    )
    .sort((a: any, b: any) => (b.usageCount || 0) - (a.usageCount || 0));

  if (selectedInfluencer) {
    return (
      <InfluencerDetailView
        couponId={selectedInfluencer.id}
        onBack={() => setSelectedInfluencer(null)}
        onPay={(id) => {
          markInfluencerPaidMutation.mutate({ id, isPaid: true });
          queryClient.invalidateQueries({ queryKey: ['influencer-detail', id] });
          setSelectedInfluencer(null);
        }}
      />
    );
  }

  return (
    <Tabs value={influencerTab} onValueChange={(value) => setInfluencerTab(value as 'general' | 'partner' | 'payments')} className="min-w-0">
      <div className="mb-5 overflow-x-auto overscroll-x-contain">
        <TabsList aria-label="Influencer Bölümleri" className="flex h-auto w-max min-w-full justify-start rounded-xl border border-zinc-800 bg-zinc-950 p-1 sm:w-auto sm:min-w-0">
          <TabsTrigger value="general" className="min-h-10 flex-1 rounded-lg px-4 text-xs font-semibold text-zinc-400 data-[state=active]:bg-zinc-100 data-[state=active]:text-zinc-950 data-[state=active]:shadow-none sm:flex-none">Genel</TabsTrigger>
          <TabsTrigger value="partner" className="min-h-10 flex-1 rounded-lg px-4 text-xs font-semibold text-zinc-400 data-[state=active]:bg-zinc-100 data-[state=active]:text-zinc-950 data-[state=active]:shadow-none sm:flex-none">Partner Panel</TabsTrigger>
          <TabsTrigger value="payments" className="min-h-10 flex-1 rounded-lg px-4 text-xs font-semibold text-zinc-400 data-[state=active]:bg-zinc-100 data-[state=active]:text-zinc-950 data-[state=active]:shadow-none sm:flex-none">Ödeme Talepleri</TabsTrigger>
        </TabsList>
      </div>
      <TabsContent value={influencerTab} className="mt-0 min-w-0 focus-visible:outline-none">
        {influencerTab === 'general' ? <div className="space-y-6">
      {influencersErrorState && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-900/60 bg-rose-950/20 p-4">
          <p role="alert" className="text-sm text-rose-200">{influencersError instanceof Error ? influencersError.message : 'Influencer kodları yüklenemedi.'}</p>
          <button type="button" onClick={() => void refetchInfluencers()} className="min-h-10 rounded-lg border border-rose-800 px-3 text-xs font-semibold text-rose-100 hover:bg-rose-900/30">Yeniden Dene</button>
        </div>
      )}

      {/* KPI cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-3">
            <Users className="w-4 h-4 text-purple-400" />
            <span className="text-xs text-zinc-400">Influencer</span>
          </div>
          <p className="text-2xl font-bold text-white">{influencers.length}</p>
          <p className="text-xs text-zinc-500 mt-1">{influencers.filter((i: any) => i.isActive).length} aktif</p>
        </div>
        <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-3">
            <TrendingUp className="w-4 h-4 text-green-400" />
            <span className="text-xs text-zinc-400">Toplam Kullanım</span>
          </div>
          <p className="text-2xl font-bold text-white">{totalUses}</p>
          <p className="text-xs text-zinc-500 mt-1">tüm zamanlar</p>
        </div>
        <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-3">
            <DollarSign className="w-4 h-4 text-yellow-400" />
            <span className="text-xs text-zinc-400">Bekleyen Ödeme</span>
          </div>
          <p className="text-2xl font-bold text-yellow-400">{fp(totalPendingAmount)}</p>
          {totalPendingCount > 0 && (
            <p className="text-xs text-yellow-500/70 mt-1">{totalPendingCount} influencer bekliyor</p>
          )}
        </div>
        <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-3">
            <ShoppingBag className="w-4 h-4 text-blue-400" />
            <span className="text-xs text-zinc-400">Toplam Ciro</span>
          </div>
          <p className="text-2xl font-bold text-blue-400">{fp(totalRevenueDriven)}</p>
          <p className="text-xs text-zinc-500 mt-1">influencer kanalıyla</p>
        </div>
      </div>

      {/* Influencer list */}
      <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-zinc-800 flex flex-col sm:flex-row sm:items-center gap-3">
          <h3 className="text-base font-semibold text-white flex-1">Influencer Listesi</h3>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-500" />
              <input
                type="text"
                placeholder="İsim, kod, instagram..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="pl-8 pr-3 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-1 focus:ring-zinc-600 w-48"
              />
            </div>
            <button
              onClick={() => setShowBulkModal(true)}
              className="flex items-center gap-1.5 px-3 py-2 bg-zinc-800 text-zinc-300 rounded-lg hover:bg-zinc-700 transition-colors border border-zinc-700 text-sm"
            >
              <Upload className="w-3.5 h-3.5" />
              Toplu Ekle
            </button>
            <button
              onClick={() => { setEditingInfluencer(null); setShowInfluencerModal(true); }}
              className="flex items-center gap-1.5 px-3 py-2 bg-white text-black rounded-lg hover:bg-zinc-200 transition-colors text-sm font-medium"
            >
              <Plus className="w-3.5 h-3.5" />
              Yeni Influencer
            </button>
          </div>
        </div>

        {influencersLoading ? (
          <div className="p-12 flex justify-center">
            <Loader2 className="w-6 h-6 animate-spin text-zinc-500" />
          </div>
        ) : filteredInfluencers.length === 0 ? (
          <div className="p-12 text-center">
            <Users className="w-10 h-10 text-zinc-700 mx-auto mb-3" />
            <p className="text-zinc-500 text-sm">
              {searchQuery ? 'Arama sonucu bulunamadı' : 'Henüz influencer kaydı yok'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-zinc-800/50">
                <tr>
                  <th className="px-5 py-3 text-left text-xs font-medium text-zinc-400 uppercase tracking-wider">Influencer</th>
                  <th className="px-5 py-3 text-left text-xs font-medium text-zinc-400 uppercase tracking-wider">Kod</th>
                  <th className="px-5 py-3 text-center text-xs font-medium text-zinc-400 uppercase tracking-wider">İndirim</th>
                  <th className="px-5 py-3 text-center text-xs font-medium text-zinc-400 uppercase tracking-wider">Komisyon</th>
                  <th className="px-5 py-3 text-center text-xs font-medium text-zinc-400 uppercase tracking-wider">Kullanım</th>
                  <th className="px-5 py-3 text-right text-xs font-medium text-zinc-400 uppercase tracking-wider">Bekleyen</th>
                  <th className="px-5 py-3 text-right text-xs font-medium text-zinc-400 uppercase tracking-wider">İşlemler</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60">
                {filteredInfluencers.map((influencer: any) => {
                  const dName = influencer.influencerName || influencer.code;
                  const pending = parseFloat(influencer.totalCommissionEarned || '0');
                  return (
                    <tr key={influencer.id} className="hover:bg-zinc-800/30 transition-colors group">
                      {/* Avatar + name */}
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className={`w-9 h-9 rounded-xl ${influencerAvatarColor(dName)} flex items-center justify-center text-white text-xs font-bold shrink-0`}>
                            {influencerInitials(dName)}
                          </div>
                          <div>
                            <p className="text-sm font-medium text-white leading-tight">{dName}</p>
                            {influencer.influencerInstagram && (
                              <a
                                href={`https://instagram.com/${influencer.influencerInstagram.replace('@','')}`}
                                target="_blank" rel="noopener noreferrer"
                                className="text-xs text-purple-400 hover:text-purple-300 transition-colors"
                                onClick={e => e.stopPropagation()}
                              >
                                @{influencer.influencerInstagram.replace('@','')}
                              </a>
                            )}
                          </div>
                        </div>
                      </td>
                      {/* Code */}
                      <td className="px-5 py-4">
                        <span className="font-mono text-xs bg-zinc-800 border border-zinc-700 px-2.5 py-1 rounded-lg text-white">{influencer.code}</span>
                      </td>
                      {/* Discount */}
                      <td className="px-5 py-4 text-center">
                        <span className="text-xs bg-blue-500/10 text-blue-400 px-2 py-0.5 rounded-full">
                          {influencer.discountType === 'percentage' ? `%${influencer.discountValue}` : fp(influencer.discountValue)}
                        </span>
                      </td>
                      {/* Commission */}
                      <td className="px-5 py-4 text-center">
                        <span className="text-xs bg-yellow-500/10 text-yellow-400 px-2 py-0.5 rounded-full">
                          {influencer.commissionType === 'percentage'
                            ? `%${influencer.commissionValue}`
                            : influencer.commissionType === 'per_use'
                            ? `${fp(influencer.commissionValue)}/kul.`
                            : fp(influencer.commissionValue)}
                        </span>
                      </td>
                      {/* Usage */}
                      <td className="px-5 py-4 text-center">
                        <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-zinc-800 text-xs font-bold text-white">
                          {influencer.usageCount || 0}
                        </span>
                      </td>
                      {/* Pending commission */}
                      <td className="px-5 py-4 text-right">
                        {pending > 0 ? (
                          <div className="flex items-center justify-end gap-2">
                            <span className="text-sm font-semibold text-yellow-400">{fp(pending)}</span>
                            <button
                              onClick={() => markInfluencerPaidMutation.mutate({ id: influencer.id, isPaid: true })}
                              className="text-xs bg-yellow-400 hover:bg-yellow-300 text-black font-semibold px-2.5 py-1 rounded-lg transition-colors"
                            >
                              Öde
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-zinc-600">Yok</span>
                        )}
                      </td>
                      {/* Actions */}
                      <td className="px-5 py-4">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => setSelectedInfluencer(influencer)}
                            className="p-1.5 hover:bg-purple-500/20 rounded-lg transition-colors text-zinc-500 hover:text-purple-400"
                            title="Detay"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => { setEditingInfluencer(influencer); setShowInfluencerModal(true); }}
                            className="p-1.5 hover:bg-zinc-700 rounded-lg transition-colors text-zinc-500 hover:text-white"
                            title="Düzenle"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => {
                              if (confirm('Bu influencer kaydını silmek istediğinize emin misiniz?')) {
                                deleteInfluencerMutation.mutate(influencer.id);
                              }
                            }}
                            className="p-1.5 hover:bg-red-500/20 rounded-lg transition-colors text-zinc-500 hover:text-red-400"
                            title="Sil"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Recent activity */}
      {analytics?.redemptions && analytics.redemptions.length > 0 && (
        <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-zinc-800 flex items-center justify-between">
            <h3 className="text-base font-semibold text-white">Son Kullanımlar</h3>
            <span className="text-xs bg-zinc-800 text-zinc-400 px-2.5 py-1 rounded-full">Son 20</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-zinc-800/50">
                <tr>
                  <th className="px-5 py-3 text-left text-xs font-medium text-zinc-400 uppercase tracking-wider">Tarih</th>
                  <th className="px-5 py-3 text-left text-xs font-medium text-zinc-400 uppercase tracking-wider">Influencer</th>
                  <th className="px-5 py-3 text-left text-xs font-medium text-zinc-400 uppercase tracking-wider">Kod</th>
                  <th className="px-5 py-3 text-left text-xs font-medium text-zinc-400 uppercase tracking-wider">Sipariş</th>
                  <th className="px-5 py-3 text-right text-xs font-medium text-zinc-400 uppercase tracking-wider">Tutar</th>
                  <th className="px-5 py-3 text-right text-xs font-medium text-zinc-400 uppercase tracking-wider">İndirim</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60">
                {analytics.redemptions.slice(0, 20).map((r: any) => (
                  <tr key={r.id} className="hover:bg-zinc-800/30 transition-colors">
                    <td className="px-5 py-3.5 text-sm text-zinc-400">
                      {new Date(r.createdAt).toLocaleDateString('tr-TR', { day:'numeric', month:'short', year:'numeric' })}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2">
                        <div className={`w-6 h-6 rounded-lg ${influencerAvatarColor(r.influencerName || '?')} flex items-center justify-center text-white text-[9px] font-bold shrink-0`}>
                          {influencerInitials(r.influencerName || '?')}
                        </div>
                        <span className="text-sm text-white">{r.influencerName || '-'}</span>
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="font-mono text-xs bg-zinc-800 px-2 py-0.5 rounded text-white">{r.couponCode}</span>
                    </td>
                    <td className="px-5 py-3.5 text-sm font-medium text-blue-400">#{r.orderNumber}</td>
                    <td className="px-5 py-3.5 text-sm text-white text-right font-medium">{fp(r.orderTotal || 0)}</td>
                    <td className="px-5 py-3.5 text-sm text-green-400 text-right">{fp(r.discountAmount || 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showInfluencerModal && (
        <InfluencerModal
          influencer={editingInfluencer}
          onClose={() => { setShowInfluencerModal(false); setEditingInfluencer(null); }}
          onSave={(data) => saveInfluencerMutation.mutate(data)}
          isSaving={saveInfluencerMutation.isPending}
        />
      )}

      {showBulkModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-zinc-800 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-white">Toplu Influencer Ekle</h3>
              <button onClick={() => { setShowBulkModal(false); setBulkText(''); setBulkError(''); }} className="text-zinc-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div className="bg-zinc-800/50 border border-zinc-700 rounded-lg p-4">
                <h4 className="text-sm font-medium text-white mb-2">Format:</h4>
                <p className="text-xs text-zinc-400 mb-2">Her satıra bir influencer, virgülle ayrılmış:</p>
                <code className="text-xs text-green-400 block bg-zinc-900 p-2 rounded">
                  İsim, Kod, Instagram, Müşteri İndirimi (%), Komisyon (%)<br/>
                  Örnek: Ayşe Yılmaz, AYSE10, @ayseyilmaz, 10, 5
                </code>
                <p className="text-xs text-zinc-500 mt-2">* İsim ve Kod zorunlu, diğerleri opsiyonel (varsayılan: %10 indirim, %5 komisyon)</p>
              </div>
              <textarea
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder="Ayşe Yılmaz, AYSE10, @ayseyilmaz, 10, 5&#10;Mehmet Kaya, MEHMET15, @mehmetkaya, 15, 7&#10;Ali Demir, ALI20, @alidemir, 20, 10"
                className="w-full h-48 bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-3 text-white text-sm placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-white/20 font-mono"
              />
              {bulkError && (
                <div className="bg-red-500/20 border border-red-500/50 rounded-lg p-3 text-sm text-red-400">
                  {bulkError}
                </div>
              )}
            </div>
            <div className="p-6 border-t border-zinc-800 flex justify-end gap-3">
              <button
                onClick={() => { setShowBulkModal(false); setBulkText(''); setBulkError(''); }}
                className="px-4 py-2 bg-zinc-800 text-white rounded-lg hover:bg-zinc-700 transition-colors"
              >
                İptal
              </button>
              <button
                onClick={handleBulkAdd}
                disabled={bulkAddMutation.isPending || !bulkText.trim()}
                className="px-4 py-2 bg-white text-black rounded-lg hover:bg-zinc-200 transition-colors disabled:opacity-50"
              >
                {bulkAddMutation.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  'Ekle'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
        </div> : <PartnerAdminPanel influencers={influencers} view={influencerTab === 'partner' ? 'accounts' : 'withdrawals'} />}
      </TabsContent>
    </Tabs>
  );
}

function AbandonedCartsPanel() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [expandedUser, setExpandedUser] = useState<string | null>(null);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [sendingAll, setSendingAll] = useState(false);

  const fp = (v: string | number) =>
    new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: 0 }).format(Number(v) || 0);

  const { data: carts = [], isLoading, refetch } = useQuery<any[]>({
    queryKey: ['admin-abandoned-carts'],
    queryFn: async () => {
      const res = await fetch('/api/admin/abandoned-carts/details', { credentials: 'include' });
      if (!res.ok) throw new Error('Sepet verileri alınamadı');
      return res.json();
    },
    staleTime: 30_000,
  });

  const sendReminder = async (userId: string, userName: string) => {
    setSendingId(userId);
    try {
      const res = await fetch(`/api/admin/abandoned-carts/${userId}/remind`, {
        method: 'POST',
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'E-posta gönderilemedi');
      toast({ title: 'Hatırlatma gönderildi', description: `${userName} adresine e-posta gönderildi.` });
    } catch (err: any) {
      toast({ title: 'Hata', description: err.message, variant: 'destructive' });
    } finally {
      setSendingId(null);
    }
  };

  const sendAll = async () => {
    setSendingAll(true);
    try {
      const res = await fetch('/api/admin/abandoned-carts/remind-all', {
        method: 'POST',
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Toplu gönderim başarısız');
      toast({
        title: 'Toplu hatırlatma tamamlandı',
        description: data.message,
      });
    } catch (err: any) {
      toast({ title: 'Hata', description: err.message, variant: 'destructive' });
    } finally {
      setSendingAll(false);
    }
  };

  const totalCartValue = carts.reduce((s: number, c: any) => s + (c.cartTotal || 0), 0);

  const daysSince = (dateStr: string) => {
    const diff = Date.now() - new Date(dateStr).getTime();
    const days = Math.floor(diff / 86_400_000);
    if (days === 0) return 'Bugün';
    if (days === 1) return '1 gün önce';
    return `${days} gün önce`;
  };

  return (
    <div className="space-y-6">
      {/* Header + KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-3">
            <ShoppingBag className="w-4 h-4 text-amber-400" />
            <span className="text-xs text-zinc-400">Terk Edilen Sepet</span>
          </div>
          <p className="text-2xl font-bold text-white">{carts.length}</p>
          <p className="text-xs text-zinc-500 mt-1">kayıtlı kullanıcı</p>
        </div>
        <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-3">
            <DollarSign className="w-4 h-4 text-green-400" />
            <span className="text-xs text-zinc-400">Potansiyel Ciro</span>
          </div>
          <p className="text-2xl font-bold text-green-400">{fp(totalCartValue)}</p>
          <p className="text-xs text-zinc-500 mt-1">tüm terk edilen sepetler</p>
        </div>
        <div className="col-span-2 lg:col-span-1 bg-zinc-900/50 border border-zinc-800 rounded-xl p-5 flex flex-col justify-between">
          <div className="flex items-center gap-2 mb-3">
            <Mail className="w-4 h-4 text-blue-400" />
            <span className="text-xs text-zinc-400">Toplu Hatırlatma</span>
          </div>
          <button
            onClick={sendAll}
            disabled={sendingAll || carts.length === 0}
            className="flex items-center justify-center gap-2 w-full px-4 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold rounded-xl transition-colors"
          >
            {sendingAll ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            {sendingAll ? 'Gönderiliyor…' : `Tümüne Gönder (${carts.length})`}
          </button>
        </div>
      </div>

      {/* Cart list */}
      <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-zinc-800 flex items-center justify-between">
          <h3 className="text-base font-semibold text-white">Terk Edilen Sepetler</h3>
          <button
            onClick={() => refetch()}
            className="flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Yenile
          </button>
        </div>

        {isLoading ? (
          <div className="p-16 flex justify-center">
            <Loader2 className="w-7 h-7 animate-spin text-zinc-500" />
          </div>
        ) : carts.length === 0 ? (
          <div className="p-16 text-center">
            <ShoppingBag className="w-12 h-12 text-zinc-700 mx-auto mb-4" />
            <p className="text-zinc-400 font-medium">Terk edilen sepet yok</p>
            <p className="text-zinc-600 text-sm mt-1">Sepetinde ürün bırakıp çıkan kayıtlı kullanıcı bulunmuyor.</p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-800/60">
            {carts.map((cart: any) => {
              const fullName = [cart.firstName, cart.lastName].filter(Boolean).join(' ') || cart.email;
              const isExpanded = expandedUser === cart.id;
              const isSending = sendingId === cart.id;

              return (
                <div key={cart.id} className="hover:bg-zinc-800/20 transition-colors">
                  {/* Row */}
                  <div className="px-5 py-4 flex items-center gap-4">
                    {/* Avatar */}
                    <div className="w-10 h-10 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center shrink-0 text-sm font-bold text-zinc-300">
                      {fullName.charAt(0).toUpperCase()}
                    </div>

                    {/* User info */}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-white truncate">{fullName}</p>
                      <div className="flex items-center gap-3 mt-0.5 flex-wrap">
                        <span className="text-xs text-zinc-400">{cart.email}</span>
                        {cart.phone && <span className="text-xs text-zinc-500">{cart.phone}</span>}
                      </div>
                    </div>

                    {/* Meta */}
                    <div className="hidden sm:flex flex-col items-end gap-0.5 shrink-0">
                      <span className="text-sm font-bold text-amber-400">{fp(cart.cartTotal)}</span>
                      <span className="text-xs text-zinc-500">{cart.itemCount} ürün</span>
                    </div>

                    {/* Time */}
                    <div className="hidden md:flex items-center gap-1.5 text-xs text-zinc-500 shrink-0 w-24 justify-end">
                      <Clock className="w-3.5 h-3.5" />
                      {daysSince(cart.oldestItemAt)}
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => setExpandedUser(isExpanded ? null : cart.id)}
                        className="p-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-white transition-colors"
                        title="Sepet içeriğini göster"
                      >
                        {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </button>
                      <button
                        onClick={() => sendReminder(cart.id, cart.email)}
                        disabled={isSending}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600/20 hover:bg-blue-600/40 border border-blue-600/30 text-blue-400 hover:text-blue-300 text-xs font-medium rounded-lg transition-colors disabled:opacity-50"
                      >
                        {isSending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
                        {isSending ? 'Gönderiliyor…' : 'Hatırlatma Gönder'}
                      </button>
                    </div>
                  </div>

                  {/* Expanded: cart items */}
                  {isExpanded && (
                    <div className="px-5 pb-4">
                      <div className="bg-zinc-800/40 border border-zinc-700/50 rounded-xl overflow-hidden">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="border-b border-zinc-700/50">
                              <th className="px-4 py-2.5 text-left text-xs font-medium text-zinc-400 uppercase tracking-wider">Ürün</th>
                              <th className="px-4 py-2.5 text-left text-xs font-medium text-zinc-400 uppercase tracking-wider hidden sm:table-cell">Varyant</th>
                              <th className="px-4 py-2.5 text-center text-xs font-medium text-zinc-400 uppercase tracking-wider">Adet</th>
                              <th className="px-4 py-2.5 text-right text-xs font-medium text-zinc-400 uppercase tracking-wider">Fiyat</th>
                              <th className="px-4 py-2.5 text-right text-xs font-medium text-zinc-400 uppercase tracking-wider">Tutar</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-zinc-700/30">
                            {cart.items.map((item: any) => (
                              <tr key={item.id} className="hover:bg-zinc-700/20">
                                <td className="px-4 py-3">
                                  <div className="flex items-center gap-3">
                                    {item.productImage ? (
                                      <img src={item.productImage} alt={item.productName} className="w-10 h-10 rounded-lg object-cover border border-zinc-700 shrink-0" />
                                    ) : (
                                      <div className="w-10 h-10 rounded-lg bg-zinc-700 border border-zinc-600 flex items-center justify-center shrink-0">
                                        <Package className="w-4 h-4 text-zinc-500" />
                                      </div>
                                    )}
                                    <span className="font-medium text-white">{item.productName}</span>
                                  </div>
                                </td>
                                <td className="px-4 py-3 text-zinc-400 hidden sm:table-cell">
                                  {item.variantDetails || <span className="text-zinc-600">—</span>}
                                </td>
                                <td className="px-4 py-3 text-center">
                                  <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-zinc-700 text-xs font-bold text-white">
                                    {item.quantity}
                                  </span>
                                </td>
                                <td className="px-4 py-3 text-right text-zinc-300">{fp(item.price)}</td>
                                <td className="px-4 py-3 text-right font-semibold text-white">{fp(parseFloat(item.price) * item.quantity)}</td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot>
                            <tr className="border-t border-zinc-700/50 bg-zinc-800/40">
                              <td colSpan={4} className="px-4 py-3 text-sm font-semibold text-zinc-300 text-right">Toplam</td>
                              <td className="px-4 py-3 text-right font-bold text-amber-400">{fp(cart.cartTotal)}</td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

const EMPTY_INVENTORY_VARIANTS: any[] = [];

function InventoryPanel() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [lowStockThreshold, setLowStockThreshold] = useState(5);
  const [selectedVariants, setSelectedVariants] = useState<{ id: string; stock: number }[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 20;

  const { data: inventoryData, isLoading: variantsLoading, isError: variantsError, refetch: refetchVariants } = useQuery({
    queryKey: ['admin-inventory'],
    queryFn: async () => {
      const res = await fetch('/api/admin/inventory', { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch inventory');
      return res.json();
    },
  });
  const allVariants = inventoryData ?? EMPTY_INVENTORY_VARIANTS;

  const { data: lowStockVariants = [], isLoading: lowStockLoading, isError: lowStockError, refetch: refetchLowStock } = useQuery({
    queryKey: ['admin-low-stock', lowStockThreshold],
    queryFn: async () => {
      const res = await fetch(`/api/admin/inventory/low-stock?threshold=${lowStockThreshold}`, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch low stock');
      return res.json();
    },
  });

  useEffect(() => {
    setSelectedVariants(current => current.filter(selected => {
      const variant = allVariants.find((item: any) => item.id === selected.id);
      return variant && !variant.product?.isArchived;
    }));
  }, [allVariants]);

  const bulkUpdateMutation = useMutation({
    mutationFn: async (updates: { variantId: string; stock: number; reason?: string }[]) => {
      const res = await fetch('/api/admin/inventory/bulk-update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ updates }),
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(result.error || 'Stok güncellenemedi');
      return result;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-inventory'] });
      queryClient.invalidateQueries({ queryKey: ['admin-low-stock'] });
      setSelectedVariants([]);
    },
    onError: (error: Error) => {
      toast({ title: 'Stok güncellenemedi', description: error.message, variant: 'destructive' });
    },
  });

  const handleStockChange = (variantId: string, newStock: number) => {
    setSelectedVariants(prev => {
      const existing = prev.find(v => v.id === variantId);
      if (existing) {
        return prev.map(v => v.id === variantId ? { ...v, stock: newStock } : v);
      }
      return [...prev, { id: variantId, stock: newStock }];
    });
  };

  const applyBulkUpdate = () => {
    const eligibleUpdates = selectedVariants.filter(selected => {
      const variant = allVariants.find((item: any) => item.id === selected.id);
      return variant && !variant.product?.isArchived;
    });
    if (eligibleUpdates.length === 0) {
      setSelectedVariants([]);
      return;
    }
    bulkUpdateMutation.mutate(eligibleUpdates.map(v => ({
      variantId: v.id,
      stock: v.stock,
      reason: 'Admin panel toplu güncelleme',
    })));
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-6">
          <div className="flex items-center gap-3">
            <Warehouse className="w-8 h-8 text-blue-400" />
            <div>
              <p className="text-sm text-zinc-400">Toplam Varyant</p>
              <p className="text-2xl font-bold text-white">{allVariants.length}</p>
            </div>
          </div>
        </div>
        <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-6">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-8 h-8 text-yellow-400" />
            <div>
              <p className="text-sm text-zinc-400">Düşük Stok</p>
              <p className="text-2xl font-bold text-yellow-400">{lowStockVariants.length}</p>
            </div>
          </div>
        </div>
        <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-6">
          <div className="flex items-center gap-3">
            <Package className="w-8 h-8 text-green-400" />
            <div>
              <p className="text-sm text-zinc-400">Toplam Stok</p>
              <p className="text-2xl font-bold text-white">
                {allVariants.reduce((sum: number, v: any) => sum + (v.stock || 0), 0)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {lowStockError ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-500/30 bg-red-500/5 p-4">
          <p className="text-sm text-red-200">Düşük stok bilgisi yüklenemedi.</p>
          <button type="button" onClick={() => refetchLowStock()} className="rounded-lg border border-zinc-700 px-3 py-2 text-sm text-zinc-200 hover:bg-zinc-800">Yeniden Dene</button>
        </div>
      ) : !lowStockLoading && lowStockVariants.length > 0 && (
        <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-xl p-6">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-yellow-400 shrink-0 mt-0.5" />
            <div>
              <h3 className="font-medium text-yellow-400">Düşük Stok Uyarısı</h3>
              <p className="text-sm text-zinc-400 mt-1">
                {lowStockVariants.length} varyantın stoğu {lowStockThreshold} adetten az.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {lowStockVariants.slice(0, 5).map((v: any) => (
                  <span key={v.id} className="px-3 py-1 bg-zinc-800 rounded-lg text-sm text-white">
                    {v.product?.name} - {v.size} ({v.stock} adet)
                  </span>
                ))}
                {lowStockVariants.length > 5 && (
                  <span className="px-3 py-1 bg-zinc-700 rounded-lg text-sm text-zinc-400">
                    +{lowStockVariants.length - 5} daha
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl overflow-hidden">
        <div className="p-6 border-b border-zinc-800 flex flex-col md:flex-row md:items-center gap-4">
          <div className="flex-1">
            <h3 className="text-lg font-semibold text-white mb-3 md:mb-0">Stok Yönetimi</h3>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={async () => {
                try {
                  const res = await fetch('/api/admin/inventory/fix-variants', {
                    method: 'POST',
                    credentials: 'include',
                  });
                  const data = await res.json();
                  if (data.success) {
                    alert(data.message);
                    queryClient.invalidateQueries({ queryKey: ['admin-inventory'] });
                  } else {
                    alert('Hata: ' + (data.error || 'Bilinmeyen hata'));
                  }
                } catch (error) {
                  alert('Varyant kontrolü başarısız');
                }
              }}
              className="flex items-center gap-2 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-500 transition-colors"
              data-testid="button-fix-variants"
            >
              <Search className="w-4 h-4" />
              Eksik Varyantları Kontrol Et
            </button>
            <button
              onClick={() => {
                queryClient.invalidateQueries({ queryKey: ['admin-inventory'] });
                queryClient.invalidateQueries({ queryKey: ['admin-low-stock'] });
              }}
              className="flex items-center gap-2 px-4 py-2 bg-zinc-800 text-white rounded-lg hover:bg-zinc-700 transition-colors border border-zinc-700"
              data-testid="button-refresh-inventory"
            >
              <RefreshCw className="w-4 h-4" />
              Yenile
            </button>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
              <input
                type="text"
                placeholder="Ürün ara..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full sm:w-64 pl-10 pr-4 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-white/20"
                data-testid="input-inventory-search"
              />
            </div>
            {selectedVariants.length > 0 && (
              <button
                onClick={applyBulkUpdate}
                disabled={bulkUpdateMutation.isPending}
                className="flex items-center gap-2 px-4 py-2 bg-white text-black rounded-lg hover:bg-zinc-200 transition-colors disabled:opacity-50"
              >
                {bulkUpdateMutation.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4" />
                )}
                {selectedVariants.length} Değişikliği Kaydet
              </button>
            )}
          </div>
        </div>

        {variantsError ? (
          <div className="p-8 text-center">
            <p className="text-red-200">Stok bilgileri yüklenemedi.</p>
            <button type="button" onClick={() => refetchVariants()} className="mt-3 rounded-lg border border-zinc-700 px-4 py-2 text-sm text-zinc-200 hover:bg-zinc-800">Yeniden Dene</button>
          </div>
        ) : variantsLoading ? (
          <div className="p-8 flex justify-center">
            <Loader2 className="w-6 h-6 animate-spin text-zinc-500" />
          </div>
        ) : (() => {
          const filteredVariants = allVariants.filter((v: any) => {
            return matchesAdminProductSearch(
              searchQuery,
              v.product || {},
              [v.sku || v.variantSku || ''],
              [v.size, v.color],
            );
          });
          const totalPages = Math.ceil(filteredVariants.length / itemsPerPage);
          const paginatedVariants = filteredVariants.slice(
            (currentPage - 1) * itemsPerPage,
            currentPage * itemsPerPage
          );

          return filteredVariants.length > 0 ? (
            <>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-zinc-800/50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-zinc-400 uppercase">Ürün</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-zinc-400 uppercase">Beden</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-zinc-400 uppercase">Renk</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-zinc-400 uppercase">Fiyat</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-zinc-400 uppercase">Stok</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800">
                    {paginatedVariants.map((v: any) => {
                      const pendingChange = selectedVariants.find(sv => sv.id === v.id);
                      const currentStock = v.product?.isArchived ? v.stock : pendingChange?.stock ?? v.stock;
                      return (
                        <tr key={v.id} className={pendingChange ? 'bg-blue-500/5' : ''}>
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-lg overflow-hidden bg-zinc-800">
                                {v.product?.images?.[0] && (
                                  <img src={v.product.images[0]} alt="" className="w-full h-full object-cover" />
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm text-white">{v.product?.name || 'Bilinmeyen'}</span>
                                {v.product?.isArchived && <span className="rounded bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-300">Arşivde</span>}
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4 text-sm text-zinc-400">{v.size || '-'}</td>
                          <td className="px-6 py-4 text-sm text-zinc-400">{v.color || '-'}</td>
                          <td className="px-6 py-4 text-sm text-white">{v.product?.basePrice || v.price} TL</td>
                          <td className="px-6 py-4">
                            <input
                              type="number"
                              value={currentStock}
                              onChange={(e) => handleStockChange(v.id, parseInt(e.target.value) || 0)}
                              disabled={!!v.product?.isArchived}
                              aria-label={`${v.product?.name || 'Ürün'} ${v.size || ''} stok miktarı${v.product?.isArchived ? ', arşivde düzenlenemez' : ''}`}
                              className={`w-20 px-2 py-1 rounded-lg text-sm ${
                                v.product?.isArchived
                                  ? 'cursor-not-allowed bg-zinc-800/60 border-zinc-700 text-zinc-500'
                                  : currentStock <= lowStockThreshold
                                  ? 'bg-yellow-500/20 border-yellow-500/50 text-yellow-400'
                                  : 'bg-zinc-800 border-zinc-700 text-white'
                              } border`}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {totalPages > 1 && (
                <div className="p-4 border-t border-zinc-800 flex items-center justify-between">
                  <p className="text-sm text-zinc-400">
                    {filteredVariants.length} sonuçtan {(currentPage - 1) * itemsPerPage + 1}-{Math.min(currentPage * itemsPerPage, filteredVariants.length)} arası gösteriliyor
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                      disabled={currentPage === 1}
                      className="px-3 py-1.5 text-sm bg-zinc-800 border border-zinc-700 rounded-lg text-white hover:bg-zinc-700 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Önceki
                    </button>
                    <div className="flex items-center gap-1">
                      {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                        let pageNum;
                        if (totalPages <= 5) {
                          pageNum = i + 1;
                        } else if (currentPage <= 3) {
                          pageNum = i + 1;
                        } else if (currentPage >= totalPages - 2) {
                          pageNum = totalPages - 4 + i;
                        } else {
                          pageNum = currentPage - 2 + i;
                        }
                        return (
                          <button
                            key={pageNum}
                            onClick={() => setCurrentPage(pageNum)}
                            className={`w-8 h-8 text-sm rounded-lg ${
                              currentPage === pageNum
                                ? 'bg-white text-black'
                                : 'bg-zinc-800 text-white hover:bg-zinc-700'
                            }`}
                          >
                            {pageNum}
                          </button>
                        );
                      })}
                    </div>
                    <button
                      onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                      disabled={currentPage === totalPages}
                      className="px-3 py-1.5 text-sm bg-zinc-800 border border-zinc-700 rounded-lg text-white hover:bg-zinc-700 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Sonraki
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="p-8 text-center text-zinc-500">
              {searchQuery ? 'Arama sonucu bulunamadı' : 'Henüz ürün varyantı yok'}
            </div>
          );
        })()}
      </div>
    </div>
  );
}

function MarketingPanel() {
  const queryClient = useQueryClient();
  const [activeSubTab, setActiveSubTab] = useState<'coupons' | 'campaigns' | 'recommendations' | 'influencers'>('coupons');
  const [showCouponModal, setShowCouponModal] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<any>(null);
  const [showInfluencerModal, setShowInfluencerModal] = useState(false);
  const [editingInfluencer, setEditingInfluencer] = useState<any>(null);
  const [showAutoCampaignModal, setShowAutoCampaignModal] = useState(false);
  const [editingAutoCampaign, setEditingAutoCampaign] = useState<any>(null);

  const { data: coupons = [], isLoading: couponsLoading } = useQuery({
    queryKey: ['admin-coupons'],
    queryFn: async () => {
      const res = await fetch('/api/admin/coupons', { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch coupons');
      return res.json();
    },
  });

  const { data: campaigns = [], isLoading: campaignsLoading } = useQuery({
    queryKey: ['admin-campaigns'],
    queryFn: async () => {
      const res = await fetch('/api/admin/campaigns', { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch campaigns');
      return res.json();
    },
  });

  const { data: autoCampaigns = [], isLoading: autoCampaignsLoading } = useQuery({
    queryKey: ['admin-auto-cart-campaigns'],
    queryFn: async () => {
      const res = await fetch('/api/admin/auto-cart-campaigns', { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch cart campaigns');
      return res.json();
    },
  });

  const { data: campaignProducts = [] } = useQuery<Product[]>({
    queryKey: ['products'],
    queryFn: async () => {
      const res = await fetch('/api/products');
      return res.ok ? res.json() : [];
    },
  });

  const { data: campaignCategories = [] } = useQuery<Category[]>({
    queryKey: ['categories'],
    queryFn: async () => {
      const res = await fetch('/api/categories');
      return res.ok ? res.json() : [];
    },
  });

  const { data: influencers = [], isLoading: influencersLoading } = useQuery({
    queryKey: ['admin-influencer-coupons'],
    queryFn: async () => {
      const res = await fetch('/api/admin/influencer-coupons', { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch influencer coupons');
      return res.json();
    },
  });

  const deleteCouponMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/admin/coupons/${id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Failed to delete coupon');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-coupons'] });
    },
  });

  const saveCouponMutation = useMutation({
    mutationFn: async (coupon: any) => {
      const isEdit = !!coupon.id;
      const res = await fetch(`/api/admin/coupons${isEdit ? `/${coupon.id}` : ''}`, {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(coupon),
      });
      if (!res.ok) throw new Error('Failed to save coupon');
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-coupons'] });
      setShowCouponModal(false);
      setEditingCoupon(null);
    },
  });

  const saveAutoCampaignMutation = useMutation({
    mutationFn: async (campaign: any) => {
      const isEdit = Boolean(campaign.id);
      const res = await fetch(`/api/admin/auto-cart-campaigns${isEdit ? `/${campaign.id}` : ''}`, {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(campaign),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Sepet kampanyası kaydedilemedi');
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-auto-cart-campaigns'] });
      queryClient.invalidateQueries({ queryKey: ['active-cart-campaign'] });
      setShowAutoCampaignModal(false);
      setEditingAutoCampaign(null);
    },
  });

  const deleteAutoCampaignMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/admin/auto-cart-campaigns/${id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Sepet kampanyası silinemedi');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-auto-cart-campaigns'] });
      queryClient.invalidateQueries({ queryKey: ['active-cart-campaign'] });
    },
  });

  const deleteInfluencerMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/admin/coupons/${id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Failed to delete influencer coupon');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-influencer-coupons'] });
      queryClient.invalidateQueries({ queryKey: ['admin-coupons'] });
    },
  });

  const saveInfluencerMutation = useMutation({
    mutationFn: async (influencer: any) => {
      const isEdit = !!influencer.id;
      const couponData = {
        code: influencer.code,
        discountType: influencer.discountType || 'percentage',
        discountValue: influencer.discountValue || '0',
        isActive: influencer.isActive,
        isInfluencerCode: true,
        influencerName: influencer.name,
        influencerInstagram: influencer.instagramHandle,
        commissionType: influencer.commissionType,
        commissionValue: influencer.commissionValue,
      };
      const res = await fetch(`/api/admin/coupons${isEdit ? `/${influencer.id}` : ''}`, {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(couponData),
      });
      if (!res.ok) throw new Error('Failed to save influencer coupon');
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-influencer-coupons'] });
      queryClient.invalidateQueries({ queryKey: ['admin-coupons'] });
      setShowInfluencerModal(false);
      setEditingInfluencer(null);
    },
  });

  const markInfluencerPaidMutation = useMutation({
    mutationFn: async ({ id }: { id: string; isPaid: boolean }) => {
      const res = await fetch(`/api/admin/influencer-coupons/${id}/pay`, {
        method: 'POST',
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Failed to update payment status');
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-influencer-coupons'] });
    },
  });

  const formatPrice = (price: string | number) => {
    return new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(Number(price) || 0);
  };

  return (
    <div className="space-y-6">
      <div className="flex gap-2">
        <button
          onClick={() => setActiveSubTab('coupons')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-colors ${
            activeSubTab === 'coupons' ? 'bg-white text-black' : 'bg-zinc-800 text-zinc-400 hover:text-white'
          }`}
        >
          <Tag className="w-4 h-4" />
          Kuponlar
        </button>
        <button
          onClick={() => setActiveSubTab('campaigns')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-colors ${
            activeSubTab === 'campaigns' ? 'bg-white text-black' : 'bg-zinc-800 text-zinc-400 hover:text-white'
          }`}
        >
          <Mail className="w-4 h-4" />
          Kampanyalar
        </button>
        <button
          onClick={() => setActiveSubTab('influencers')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-colors ${
            activeSubTab === 'influencers' ? 'bg-white text-black' : 'bg-zinc-800 text-zinc-400 hover:text-white'
          }`}
        >
          <Users className="w-4 h-4" />
          Influencerlar
        </button>
        <button
          onClick={() => setActiveSubTab('recommendations')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-colors ${
            activeSubTab === 'recommendations' ? 'bg-white text-black' : 'bg-zinc-800 text-zinc-400 hover:text-white'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          Ürün Önerileri
        </button>
      </div>

      {activeSubTab === 'coupons' && (
        <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl overflow-hidden">
          <div className="p-6 border-b border-zinc-800 flex items-center justify-between">
            <h3 className="text-lg font-semibold text-white">İndirim Kuponları</h3>
            <button
              onClick={() => { setEditingCoupon(null); setShowCouponModal(true); }}
              className="flex items-center gap-2 px-4 py-2 bg-white text-black rounded-lg hover:bg-zinc-200 transition-colors"
            >
              <Plus className="w-4 h-4" />
              Yeni Kupon
            </button>
          </div>

          {couponsLoading ? (
            <div className="p-8 flex justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-zinc-500" />
            </div>
          ) : coupons.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-zinc-800/50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-zinc-400 uppercase">Kod</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-zinc-400 uppercase">İndirim</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-zinc-400 uppercase">Kullanım</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-zinc-400 uppercase">Durum</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-zinc-400 uppercase">Geçerlilik</th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-zinc-400 uppercase">İşlemler</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800">
                  {coupons.map((coupon: any) => (
                    <tr key={coupon.id}>
                      <td className="px-6 py-4">
                        <span className="font-mono text-sm bg-zinc-800 px-2 py-1 rounded text-white">{coupon.code}</span>
                      </td>
                      <td className="px-6 py-4 text-sm text-white">
                        {coupon.discountType === 'percentage' 
                          ? `%${coupon.discountValue}` 
                          : formatPrice(coupon.discountValue)
                        }
                      </td>
                      <td className="px-6 py-4 text-sm text-zinc-400">
                        {coupon.usageCount || 0} / {coupon.usageLimit || '∞'}
                      </td>
                      <td className="px-6 py-4">
                        <span className={`px-2 py-1 text-xs rounded ${
                          coupon.isActive ? 'bg-green-500/20 text-green-400' : 'bg-zinc-700 text-zinc-400'
                        }`}>
                          {coupon.isActive ? 'Aktif' : 'Pasif'}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm text-zinc-400">
                        {coupon.expiresAt 
                          ? new Date(coupon.expiresAt).toLocaleDateString('tr-TR')
                          : 'Süresiz'
                        }
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => { setEditingCoupon(coupon); setShowCouponModal(true); }}
                            className="p-2 hover:bg-zinc-700 rounded-lg transition-colors text-zinc-400 hover:text-white"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => { if (confirm('Bu kuponu silmek istediğinize emin misiniz?')) deleteCouponMutation.mutate(coupon.id); }}
                            className="p-2 hover:bg-red-500/20 rounded-lg transition-colors text-zinc-400 hover:text-red-400"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-8 text-center text-zinc-500">
              Henüz kupon oluşturulmamış
            </div>
          )}
        </div>
      )}

      {activeSubTab === 'campaigns' && (
        <div className="space-y-6">
          <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl overflow-hidden">
            <div className="p-6 border-b border-zinc-800 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-lg font-semibold text-white">Otomatik Sepet Kampanyaları</h3>
                <p className="text-sm text-zinc-500 mt-1">Örneğin 2 ürün alana 3. ürün %50 indirimli</p>
              </div>
              <button
                onClick={() => { setEditingAutoCampaign(null); setShowAutoCampaignModal(true); }}
                className="flex items-center justify-center gap-2 px-4 py-2 bg-white text-black rounded-lg hover:bg-zinc-200 transition-colors"
              >
                <Plus className="w-4 h-4" />
                Yeni Sepet Kampanyası
              </button>
            </div>
            {autoCampaignsLoading ? (
              <div className="p-8 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-zinc-500" /></div>
            ) : autoCampaigns.length > 0 ? (
              <div className="divide-y divide-zinc-800">
                {autoCampaigns.map((campaign: any) => (
                  <div key={campaign.id} className="p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                         <h4 className="font-medium text-white">{getCampaignPresentation(campaign).name}</h4>
                        <span className={`px-2 py-0.5 text-xs rounded ${campaign.isActive ? 'bg-emerald-500/20 text-emerald-400' : 'bg-zinc-700 text-zinc-400'}`}>
                          {campaign.isActive ? 'Aktif' : 'Pasif'}
                        </span>
                      </div>
                       <p className="text-sm text-zinc-400 mt-1">
                         {campaign.campaignType === 'direct'
                           ? `${getCampaignPresentation(campaign).name} • Sepete bir kez uygulanır`
                           : `${campaign.buyQuantity}+${campaign.rewardQuantity} • En ucuz uygun üründe %${campaign.discountPercentage} indirim`}
                       </p>
                      <p className="text-xs text-zinc-500 mt-1 max-w-xl">
                         {getCampaignPresentation(campaign).description}
                      </p>
                      <p className="text-xs text-zinc-500 mt-1">
                        {campaign.scopeType === 'all' ? 'Tüm ürünler' : campaign.scopeType === 'categories' ? 'Seçili kategoriler' : 'Seçili ürünler'}
                         {campaign.campaignType === 'direct'
                           ? ' • İndirim yalnızca kapsama giren ürünlerin toplamına uygulanır'
                           : campaign.maxApplications ? ` • En fazla ${campaign.maxApplications} uygulama` : ' • Tekrarlanabilir'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => { setEditingAutoCampaign(campaign); setShowAutoCampaignModal(true); }}
                        className="p-2 hover:bg-zinc-700 rounded-lg transition-colors text-zinc-400 hover:text-white"
                        aria-label="Kampanyayı düzenle"
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => {
                          if (confirm('Bu sepet kampanyasını silmek istediğinize emin misiniz?')) {
                            deleteAutoCampaignMutation.mutate(campaign.id);
                          }
                        }}
                        className="p-2 hover:bg-red-500/20 rounded-lg transition-colors text-zinc-400 hover:text-red-400"
                        aria-label="Kampanyayı sil"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-8 text-center text-zinc-500">
                <BadgePercent className="w-10 h-10 mx-auto mb-3 opacity-50" />
                Henüz otomatik sepet kampanyası oluşturulmamış
              </div>
            )}
          </div>

          <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl overflow-hidden">
          <div className="p-6 border-b border-zinc-800 flex items-center justify-between">
            <h3 className="text-lg font-semibold text-white">E-posta Kampanyaları</h3>
            <div className="text-sm text-zinc-500">
              E-posta gönderimi için SendGrid veya Resend entegrasyonu gereklidir
            </div>
          </div>

          {campaignsLoading ? (
            <div className="p-8 flex justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-zinc-500" />
            </div>
          ) : campaigns.length > 0 ? (
            <div className="divide-y divide-zinc-800">
              {campaigns.map((campaign: any) => (
                <div key={campaign.id} className="p-6 flex items-center justify-between">
                  <div>
                    <h4 className="font-medium text-white">{campaign.name}</h4>
                    <p className="text-sm text-zinc-400 mt-1">{campaign.description}</p>
                    <div className="flex items-center gap-4 mt-2 text-xs text-zinc-500">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {new Date(campaign.createdAt).toLocaleDateString('tr-TR')}
                      </span>
                      <span className={`px-2 py-0.5 rounded ${
                        campaign.status === 'active' ? 'bg-green-500/20 text-green-400' :
                        campaign.status === 'completed' ? 'bg-blue-500/20 text-blue-400' :
                        'bg-zinc-700 text-zinc-400'
                      }`}>
                        {campaign.status === 'active' ? 'Aktif' :
                         campaign.status === 'completed' ? 'Tamamlandı' : 'Taslak'}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button className="p-2 hover:bg-zinc-700 rounded-lg transition-colors text-zinc-400 hover:text-white">
                      <Eye className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-8 text-center text-zinc-500">
              <Mail className="w-12 h-12 mx-auto mb-4 opacity-50" />
              <p>Henüz kampanya oluşturulmamış</p>
              <p className="text-xs mt-2">E-posta kampanyaları için önce bir e-posta servisi entegrasyonu yapmanız gerekiyor</p>
            </div>
          )}
          </div>
        </div>
      )}

      {activeSubTab === 'influencers' && (
        <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl overflow-hidden">
          <div className="p-6 border-b border-zinc-800 flex items-center justify-between">
            <div>
              <h3 className="text-lg font-semibold text-white">Influencer Takip Sistemi</h3>
              <p className="text-sm text-zinc-500 mt-1">Instagram influencer kodları ve komisyon takibi</p>
            </div>
            <button
              onClick={() => { setEditingInfluencer(null); setShowInfluencerModal(true); }}
              className="flex items-center gap-2 px-4 py-2 bg-white text-black rounded-lg hover:bg-zinc-200 transition-colors"
            >
              <Plus className="w-4 h-4" />
              Yeni Influencer
            </button>
          </div>

          {influencersLoading ? (
            <div className="p-8 flex justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-zinc-500" />
            </div>
          ) : influencers.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-zinc-800/50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-zinc-400 uppercase">Influencer</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-zinc-400 uppercase">Kod</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-zinc-400 uppercase">Komisyon Tipi</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-zinc-400 uppercase">Kullanım</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-zinc-400 uppercase">Kazanç</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-zinc-400 uppercase">Durum</th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-zinc-400 uppercase">İşlemler</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800">
                  {[...influencers].sort((a: any, b: any) => (b.usageCount || 0) - (a.usageCount || 0)).map((inf: any) => (
                    <tr key={inf.id} className="hover:bg-zinc-800/30">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 bg-gradient-to-br from-purple-500 to-pink-500 rounded-full flex items-center justify-center">
                            <span className="text-white font-bold text-sm">
                              {(inf.influencerName || inf.code)?.charAt(0).toUpperCase() || 'I'}
                            </span>
                          </div>
                          <div>
                            <div className="font-medium text-white">{inf.influencerName || inf.code}</div>
                            {inf.influencerInstagram && (
                              <a 
                                href={`https://instagram.com/${inf.influencerInstagram.replace('@', '')}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-sm text-pink-400 hover:text-pink-300 flex items-center gap-1"
                              >
                                @{inf.influencerInstagram.replace('@', '')}
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className="font-mono text-sm bg-zinc-800 px-2 py-1 rounded text-white">
                          {inf.code}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm text-zinc-400">
                        {inf.commissionType === 'percentage' && `%${inf.commissionValue} sipariş başına`}
                        {inf.commissionType === 'per_use' && `${formatPrice(inf.commissionValue)} kullanım başına`}
                        {inf.commissionType === 'fixed_total' && `${formatPrice(inf.commissionValue)} toplam`}
                        {!inf.commissionType && 'Belirlenmemiş'}
                      </td>
                      <td className="px-6 py-4 text-sm text-white">
                        {inf.usageCount || 0} kez
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-green-400 font-medium">
                          {formatPrice(inf.totalCommissionEarned || 0)}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex flex-col gap-1">
                          <span className={`px-2 py-0.5 text-xs rounded w-fit ${
                            inf.isActive ? 'bg-green-500/20 text-green-400' : 'bg-zinc-700 text-zinc-400'
                          }`}>
                            {inf.isActive ? 'Aktif' : 'Pasif'}
                          </span>
                          <span className={`px-2 py-0.5 text-xs rounded w-fit ${
                            inf.isPaid ? 'bg-blue-500/20 text-blue-400' : 'bg-yellow-500/20 text-yellow-400'
                          }`}>
                            {inf.isPaid ? 'Ödendi' : 'Ödeme Bekliyor'}
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {!inf.isPaid && Number(inf.totalCommissionEarned || 0) > 0 && (
                            <button
                              onClick={() => { 
                                if (confirm(`${inf.influencerName || inf.code} için ${formatPrice(inf.totalCommissionEarned)} tutarını ödendi olarak işaretlemek istiyor musunuz?`))
                                  markInfluencerPaidMutation.mutate({ id: inf.id, isPaid: true });
                              }}
                              className="p-2 hover:bg-green-500/20 rounded-lg transition-colors text-zinc-400 hover:text-green-400"
                              title="Ödendi olarak işaretle"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            onClick={() => { setEditingInfluencer(inf); setShowInfluencerModal(true); }}
                            className="p-2 hover:bg-zinc-700 rounded-lg transition-colors text-zinc-400 hover:text-white"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => { 
                              if (confirm('Bu influencer\'ı silmek istediğinize emin misiniz?')) 
                                deleteInfluencerMutation.mutate(inf.id); 
                            }}
                            className="p-2 hover:bg-red-500/20 rounded-lg transition-colors text-zinc-400 hover:text-red-400"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-8 text-center text-zinc-500">
              <Users className="w-12 h-12 mx-auto mb-4 opacity-50" />
              <p>Henüz influencer eklenmemiş</p>
              <p className="text-xs mt-2">Influencer kodları ile satışları takip edin ve komisyon hesaplayın</p>
            </div>
          )}
        </div>
      )}

      {activeSubTab === 'recommendations' && (
        <ProductRecommendationsPanel products={campaignProducts} />
      )}

      {showCouponModal && (
        <CouponModal
          coupon={editingCoupon}
          onClose={() => { setShowCouponModal(false); setEditingCoupon(null); }}
          onSave={(coupon) => saveCouponMutation.mutate(coupon)}
          isSaving={saveCouponMutation.isPending}
        />
      )}

      {showInfluencerModal && (
        <InfluencerModal
          influencer={editingInfluencer}
          onClose={() => { setShowInfluencerModal(false); setEditingInfluencer(null); }}
          onSave={(influencer) => saveInfluencerMutation.mutate(influencer)}
          isSaving={saveInfluencerMutation.isPending}
        />
      )}

      {showAutoCampaignModal && (
        <AutoCartCampaignModal
          campaign={editingAutoCampaign}
          products={campaignProducts}
          categories={campaignCategories}
          onClose={() => { setShowAutoCampaignModal(false); setEditingAutoCampaign(null); }}
          onSave={(campaign) => saveAutoCampaignMutation.mutate(campaign)}
          isSaving={saveAutoCampaignMutation.isPending}
          error={saveAutoCampaignMutation.error instanceof Error ? saveAutoCampaignMutation.error.message : null}
        />
      )}
    </div>
  );
}

function ProductRecommendationsPanel({ products }: { products: Product[] }) {
  const queryClient = useQueryClient();
  const [selectedProductId, setSelectedProductId] = useState('');
  const selectedProduct = products.find(product => product.id === selectedProductId);
  const [relatedProductIds, setRelatedProductIds] = useState<string[]>([]);
  const { data: performance = [] } = useQuery<Array<{
    source: string;
    views: number;
    adds: number;
    notifications: number;
    conversions: number;
    averageCartValue: number;
  }>>({
    queryKey: ['admin-recommendation-performance'],
    queryFn: async () => {
      const res = await fetch('/api/admin/analytics/recommendations', { credentials: 'include' });
      if (!res.ok) return [];
      return res.json();
    },
  });

  useEffect(() => {
    setRelatedProductIds(selectedProduct?.relatedProductIds || []);
  }, [selectedProduct?.id, selectedProduct?.relatedProductIds]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!selectedProduct) throw new Error('Ürün seçin');
      const res = await fetch(`/api/admin/products/${selectedProduct.id}/recommendations`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ relatedProductIds }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Öneriler kaydedilemedi');
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
    },
  });

  const toggleRelatedProduct = (productId: string) => {
    setRelatedProductIds(current =>
      current.includes(productId)
        ? current.filter(id => id !== productId)
        : [...current, productId],
    );
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Görüntülenme', value: performance.reduce((sum, item) => sum + item.views, 0) },
          { label: 'Sepete ekleme', value: performance.reduce((sum, item) => sum + item.adds, 0) },
          { label: 'Haber ver isteği', value: performance.reduce((sum, item) => sum + item.notifications, 0) },
          { label: 'Öneriden sipariş', value: performance.reduce((sum, item) => sum + item.conversions, 0) },
        ].map(metric => (
          <div key={metric.label} className="rounded-xl bg-zinc-900/50 border border-zinc-800 p-4">
            <p className="text-xs text-zinc-500">{metric.label}</p>
            <p className="text-2xl font-semibold text-white mt-1">{metric.value}</p>
          </div>
        ))}
      </div>

      <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl overflow-hidden">
        <div className="p-6 border-b border-zinc-800">
          <h3 className="text-lg font-semibold text-white">Tamamlayıcı Ürün Eşleştirmeleri</h3>
          <p className="text-sm text-zinc-500 mt-1">
            Bir ürün sepetteyken gösterilecek ilgili ürünleri seçin. Sepette bulunan ürünler müşteriye tekrar önerilmez.
          </p>
        </div>
        <div className="p-6 grid gap-6 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
          <div>
            <label className="block text-sm text-zinc-400 mb-2">Ana ürün</label>
            <select
              value={selectedProductId}
              onChange={event => setSelectedProductId(event.target.value)}
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2.5 text-white text-sm"
              data-testid="select-recommendation-product"
            >
              <option value="">Ürün seçin</option>
              {products.map(product => (
                <option key={product.id} value={product.id}>{product.name}</option>
              ))}
            </select>
            {selectedProduct && (
              <div className="mt-4 p-4 rounded-lg bg-zinc-800/60 border border-zinc-700">
                <p className="text-xs text-zinc-500">Seçili ürün</p>
                <p className="text-sm text-white font-medium mt-1">{selectedProduct.name}</p>
                <p className="text-xs text-zinc-500 mt-2">{relatedProductIds.length} tamamlayıcı ürün seçildi</p>
              </div>
            )}
          </div>
          <div>
            <label className="block text-sm text-zinc-400 mb-2">Sepette önerilecek ürünler</label>
            {selectedProduct ? (
              <>
                <div className="max-h-72 overflow-y-auto border border-zinc-700 rounded-lg divide-y divide-zinc-800">
                  {products.filter(product => product.id !== selectedProduct.id).map(product => (
                    <label key={product.id} className="flex items-center gap-3 p-3 cursor-pointer hover:bg-zinc-800/70">
                      <input
                        type="checkbox"
                        checked={relatedProductIds.includes(product.id)}
                        onChange={() => toggleRelatedProduct(product.id)}
                        data-testid={`checkbox-related-product-${product.id}`}
                      />
                      {product.images?.[0] && <img src={product.images[0]} alt="" className="w-9 h-9 rounded object-cover" />}
                      <span className="text-sm text-zinc-200">{product.name}</span>
                    </label>
                  ))}
                </div>
                {saveMutation.error && (
                  <p className="text-sm text-red-400 mt-3">{saveMutation.error.message}</p>
                )}
                <button
                  onClick={() => saveMutation.mutate()}
                  disabled={saveMutation.isPending}
                  className="mt-4 px-4 py-2 bg-white text-black rounded-lg text-sm font-medium hover:bg-zinc-200 disabled:opacity-60"
                  data-testid="button-save-product-recommendations"
                >
                  {saveMutation.isPending ? 'Kaydediliyor...' : 'Önerileri Kaydet'}
                </button>
              </>
            ) : (
              <div className="h-40 rounded-lg border border-dashed border-zinc-700 flex items-center justify-center text-sm text-zinc-500">
                Eşleştirmeleri düzenlemek için bir ürün seçin
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function AutoCartCampaignModal({
  campaign,
  products,
  categories,
  onClose,
  onSave,
  isSaving,
  error,
}: {
  campaign: any;
  products: Product[];
  categories: Category[];
  onClose: () => void;
  onSave: (campaign: any) => void;
  isSaving: boolean;
  error: string | null;
}) {
  const initialCampaignType = campaign?.campaignType === 'direct' ? 'direct' : 'quantity';
  const [formData, setFormData] = useState({
    campaignType: initialCampaignType,
    discountType: initialCampaignType === 'direct' && campaign?.discountType === 'fixed' ? 'fixed' : 'percentage',
    discountAmount: String(campaign?.discountAmount ?? '0.00'),
    customerMessage: '',
    buyQuantity: String(campaign?.buyQuantity || 2),
    rewardQuantity: String(campaign?.rewardQuantity || 1),
    discountPercentage: String(campaign?.discountPercentage ?? 50),
    scopeType: campaign?.scopeType || 'all',
    includedCategoryIds: campaign?.includedCategoryIds || [],
    includedProductIds: campaign?.includedProductIds || [],
    excludedCategoryIds: campaign?.excludedCategoryIds || [],
    excludedProductIds: campaign?.excludedProductIds || [],
    maxApplications: campaign?.maxApplications ? String(campaign.maxApplications) : '',
    startsAt: campaign?.startsAt ? new Date(campaign.startsAt).toISOString().slice(0, 10) : '',
    endsAt: campaign?.endsAt ? new Date(campaign.endsAt).toISOString().slice(0, 10) : '',
    isActive: campaign?.isActive ?? true,
  });
  const toggle = (field: 'includedCategoryIds' | 'includedProductIds' | 'excludedCategoryIds' | 'excludedProductIds', id: string) => {
    setFormData(current => ({
      ...current,
      [field]: current[field].includes(id)
        ? current[field].filter((value: string) => value !== id)
        : [...current[field], id],
    }));
  };
  const isDirect = formData.campaignType === 'direct';
  const amount = formData.discountType === 'fixed' ? Number(formData.discountAmount) : Number(formData.discountPercentage);
  const discountValid = formData.discountType === 'fixed'
    ? Number.isFinite(amount) && amount > 0 && amount <= 99999999.99 && /^\d+(\.\d{1,2})?$/.test(formData.discountAmount)
    : Number.isFinite(amount) && amount > 0 && amount <= 100;
  const scopeValid = formData.scopeType === 'all'
    || (formData.scopeType === 'categories' && formData.includedCategoryIds.length > 0)
    || (formData.scopeType === 'products' && formData.includedProductIds.length > 0);
  const datesValid = !formData.startsAt || !formData.endsAt || formData.startsAt <= formData.endsAt;
  const quantityValid = isDirect || (
    Number.isInteger(Number(formData.buyQuantity)) && Number(formData.buyQuantity) > 0
    && Number.isInteger(Number(formData.rewardQuantity)) && Number(formData.rewardQuantity) > 0
    && (!formData.maxApplications || (Number.isInteger(Number(formData.maxApplications)) && Number(formData.maxApplications) > 0))
  );
  const formValid = discountValid && scopeValid && datesValid && quantityValid;
  const handleSubmit = () => {
    if (!formValid) return;
    const campaignCopy = getCampaignPresentation({
      campaignType: formData.campaignType,
      discountType: formData.discountType,
      discountPercentage: formData.discountPercentage,
      discountAmount: formData.discountAmount,
    });
    onSave({
      ...(campaign?.id ? { id: campaign.id } : {}),
      campaignType: formData.campaignType,
      discountType: formData.discountType,
      discountAmount: isDirect && formData.discountType === 'fixed' ? Number(amount).toFixed(2) : '0.00',
      name: campaignCopy.name,
      description: campaignCopy.description,
      customerMessage: formData.customerMessage || null,
      buyQuantity: isDirect ? 1 : Number(formData.buyQuantity),
      rewardQuantity: isDirect ? 1 : Number(formData.rewardQuantity),
      discountPercentage: isDirect && formData.discountType === 'fixed' ? 0 : Number(formData.discountPercentage),
      maxApplications: isDirect || !formData.maxApplications ? null : Number(formData.maxApplications),
      scopeType: formData.scopeType,
      includedCategoryIds: formData.includedCategoryIds,
      includedProductIds: formData.includedProductIds,
      excludedCategoryIds: formData.excludedCategoryIds,
      excludedProductIds: formData.excludedProductIds,
      isActive: formData.isActive,
      startsAt: formData.startsAt || null,
      endsAt: formData.endsAt || null,
    });
  };
  const SelectionList = ({
    title,
    items,
    selected,
    onToggle,
  }: {
    title: string;
    items: Array<{ id: string; name: string }>;
    selected: string[];
    onToggle: (id: string) => void;
  }) => (
    <div>
      <p className="text-xs font-medium text-zinc-400 mb-2">{title}</p>
      <div className="max-h-32 overflow-y-auto space-y-1 border border-zinc-700 rounded-lg p-2">
        {items.map(item => (
          <label key={item.id} className="flex items-center gap-2 text-xs text-zinc-300 hover:text-white cursor-pointer p-1">
            <input type="checkbox" checked={selected.includes(item.id)} onChange={() => onToggle(item.id)} />
            <span className="truncate">{item.name}</span>
          </label>
        ))}
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-3 sm:p-4">
      <div data-testid="auto-cart-campaign-dialog" role="dialog" aria-modal="true" aria-label="Sepet kampanyası" className="bg-zinc-900 rounded-xl w-full max-w-3xl max-h-[92dvh] flex flex-col overflow-hidden">
        <div className="p-4 sm:p-6 border-b border-zinc-800 flex items-start justify-between gap-4 shrink-0">
          <div>
            <h3 className="text-lg font-semibold text-white">{campaign ? 'Sepet Kampanyasını Düzenle' : 'Yeni Sepet Kampanyası'}</h3>
            <p className="text-sm text-zinc-500 mt-1">
              {isDirect
                ? 'Adet koşulu yoktur. İndirim sepette bir kez, yalnızca kapsamdaki uygun ürünlerin toplamına uygulanır. Kupon indirimi kampanyadan sonra hesaplanır.'
                : 'Alınacak adet tüm ürünlerden sayılır. İndirim yalnızca aşağıda seçtiğiniz kapsamdaki uygun ürüne uygulanır.'}
            </p>
          </div>
          <button onClick={onClose} className="text-zinc-400 hover:text-white"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-4 sm:p-6 space-y-5 overflow-y-auto min-h-0 flex-1">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-zinc-400 mb-2">Kampanya Türü</label>
              <select value={formData.campaignType} onChange={e => setFormData(current => ({ ...current, campaignType: e.target.value, ...(e.target.value === 'quantity' && current.discountType === 'fixed' ? { discountType: 'percentage' } : {}) }))} className="w-full px-3 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-white">
                <option value="quantity">Adet koşullu kampanya</option>
                <option value="direct">Doğrudan sepet indirimi</option>
              </select>
            </div>
            <div>
              <label className="block text-sm text-zinc-400 mb-2">İndirim Türü</label>
              <select value={formData.discountType} onChange={e => setFormData(current => ({ ...current, discountType: e.target.value }))} className="w-full px-3 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-white">
                <option value="percentage">Yüzde (%)</option>
                {isDirect && <option value="fixed">Sabit tutar (TL)</option>}
              </select>
            </div>
          </div>
          <div className="rounded-lg border border-zinc-700 bg-zinc-800/50 p-4">
            <p className="text-xs font-medium text-zinc-400 mb-1">Kampanya Başlığı</p>
            <p className="text-sm font-medium text-white">{getCampaignPresentation({ campaignType: formData.campaignType, discountType: formData.discountType, discountPercentage: formData.discountPercentage, discountAmount: formData.discountAmount }).name}</p>
            <p className="text-xs font-medium text-zinc-400 mt-3 mb-1">Kampanya Açıklaması</p>
            <p className="text-sm text-zinc-300">{getCampaignPresentation({ campaignType: formData.campaignType, discountType: formData.discountType, discountPercentage: formData.discountPercentage, discountAmount: formData.discountAmount }).description}</p>
            <p className="text-xs text-zinc-500 mt-3">Bu metinler müşteriyi kampanyaya yönlendirmek için otomatik kullanılır.</p>
          </div>
          <div className={`grid gap-4 ${!isDirect ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
            {!isDirect && <>
              <div>
                <label className="block text-sm text-zinc-400 mb-2">Alınacak Adet *</label>
                <input type="number" min="1" step="1" value={formData.buyQuantity} onChange={e => setFormData(current => ({ ...current, buyQuantity: e.target.value }))} className="w-full px-3 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-white" />
              </div>
              <div>
                <label className="block text-sm text-zinc-400 mb-2">İndirimli Adet *</label>
                <input type="number" min="1" step="1" value={formData.rewardQuantity} onChange={e => setFormData(current => ({ ...current, rewardQuantity: e.target.value }))} className="w-full px-3 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-white" />
              </div>
            </>}
            <div>
              <label className="block text-sm text-zinc-400 mb-2">{formData.discountType === 'fixed' ? 'Sepet indirimi (TL) *' : 'İndirim (%) *'}</label>
              {formData.discountType === 'fixed' ? (
                <input type="number" min="0.01" max="99999999.99" step="0.01" value={formData.discountAmount} onChange={e => setFormData(current => ({ ...current, discountAmount: e.target.value }))} className="w-full px-3 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-white" />
              ) : (
                <input type="number" min="0.01" max="100" step="0.01" value={formData.discountPercentage} onChange={e => setFormData(current => ({ ...current, discountPercentage: e.target.value }))} className="w-full px-3 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-white" />
              )}
              <p className="text-xs text-zinc-500 mt-1">
                {formData.discountType === 'fixed' ? 'Tutar uygun ürünlerin toplamını aşamaz ve sepete yalnızca bir kez uygulanır.' : isDirect ? 'Yüzde indirimi uygun ürünlerin tüm adetlerine uygulanır.' : 'Yüzde indirimi adet koşulu sağlandığında uygulanır.'}
              </p>
            </div>
          </div>
          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm text-zinc-400 mb-2">İndirimli Ürün Kapsamı</label>
              <select value={formData.scopeType} onChange={e => setFormData(current => ({ ...current, scopeType: e.target.value }))} className="w-full px-3 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-white">
                <option value="all">Tüm ürünler</option>
                <option value="categories">Seçili kategoriler</option>
                <option value="products">Seçili ürünler</option>
              </select>
            </div>
            {!isDirect && <div>
              <label className="block text-sm text-zinc-400 mb-2">En Fazla Uygulama</label>
              <input type="number" min="1" value={formData.maxApplications} onChange={e => setFormData(current => ({ ...current, maxApplications: e.target.value }))} placeholder="Boşsa tekrar eder" className="w-full px-3 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-white" />
            </div>}
            <label className="flex items-end gap-3 pb-2 text-sm text-zinc-300 cursor-pointer">
              <input type="checkbox" checked={formData.isActive} onChange={e => setFormData(current => ({ ...current, isActive: e.target.checked }))} />
              Kampanya aktif
            </label>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-zinc-400 mb-2">Başlangıç Tarihi</label>
              <input type="date" value={formData.startsAt} onChange={e => setFormData(current => ({ ...current, startsAt: e.target.value }))} className="w-full px-3 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-white" />
            </div>
            <div>
              <label className="block text-sm text-zinc-400 mb-2">Bitiş Tarihi</label>
              <input type="date" value={formData.endsAt} onChange={e => setFormData(current => ({ ...current, endsAt: e.target.value }))} className="w-full px-3 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-white" />
            </div>
          </div>
          {formData.scopeType === 'categories' && (
            <SelectionList title="İndirim Uygulanacak Kategoriler" items={categories} selected={formData.includedCategoryIds} onToggle={id => toggle('includedCategoryIds', id)} />
          )}
          {formData.scopeType === 'products' && (
            <SelectionList title="İndirim Uygulanacak Ürünler" items={products} selected={formData.includedProductIds} onToggle={id => toggle('includedProductIds', id)} />
          )}
          {!scopeValid && formData.scopeType !== 'all' && <p className="text-xs text-amber-300">Devam etmek için en az bir kapsam kategorisi veya ürünü seçin.</p>}
          <div className="grid sm:grid-cols-2 gap-4 pt-2 border-t border-zinc-800">
            <SelectionList title="İndirimden Hariç Kategoriler" items={categories} selected={formData.excludedCategoryIds} onToggle={id => toggle('excludedCategoryIds', id)} />
            <SelectionList title="İndirimden Hariç Ürünler" items={products} selected={formData.excludedProductIds} onToggle={id => toggle('excludedProductIds', id)} />
          </div>
          {!datesValid && <p className="text-xs text-red-400">Bitiş tarihi başlangıç tarihinden önce olamaz.</p>}
          {!discountValid && <p className="text-xs text-red-400">{formData.discountType === 'fixed' ? 'Tutar 0,01 ile 99.999.999,99 TL arasında olmalıdır.' : 'Yüzde 0’dan büyük ve 100’e eşit veya küçük olmalıdır.'}</p>}
          {error && <p role="alert" className="text-sm text-red-300 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{error}</p>}
        </div>
        <div className="p-4 sm:p-6 border-t border-zinc-800 flex justify-end gap-3 shrink-0">
          <button onClick={onClose} className="px-4 py-2 text-zinc-400 hover:text-white">İptal</button>
          <button onClick={handleSubmit} disabled={isSaving || !formValid} className="flex items-center gap-2 px-5 py-2 bg-white text-black rounded-lg hover:bg-zinc-200 disabled:opacity-50">
            {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
            {campaign ? 'Güncelle' : 'Oluştur'}
          </button>
        </div>
      </div>
    </div>
  );
}

function InfluencerModal({
  influencer,
  onClose,
  onSave,
  isSaving
}: {
  influencer: any;
  onClose: () => void;
  onSave: (influencer: any) => void;
  isSaving: boolean;
}) {
  const formatPrice = (price: string | number) => {
    const num = typeof price === 'string' ? parseFloat(price) : price;
    return new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(num || 0);
  };

  const [formData, setFormData] = useState({
    name: influencer?.influencerName || '',
    code: influencer?.code || '',
    instagramHandle: influencer?.influencerInstagram || '',
    commissionType: influencer?.commissionType || 'percentage',
    commissionValue: influencer?.commissionValue || '',
    discountType: influencer?.discountType || 'percentage',
    discountValue: influencer?.discountValue || '10',
    isActive: influencer?.isActive ?? true,
  });

  const handleSubmit = () => {
    onSave({
      ...(influencer?.id && { id: influencer.id }),
      ...formData,
      commissionValue: formData.commissionValue.toString(),
    });
  };

  return (
    <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
      <div className="bg-zinc-900 rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b border-zinc-800 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-white">
            {influencer ? 'Influencer Düzenle' : 'Yeni Influencer Ekle'}
          </h3>
          <button onClick={onClose} className="text-zinc-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-zinc-400 mb-2">İsim *</label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => setFormData(p => ({ ...p, name: e.target.value }))}
              placeholder="Influencer adı"
              className="w-full px-4 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-white"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-zinc-400 mb-2">İndirim Kodu *</label>
            <input
              type="text"
              value={formData.code}
              onChange={(e) => setFormData(p => ({ ...p, code: e.target.value.toUpperCase() }))}
              placeholder="INFLUENCER20"
              className="w-full px-4 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-white font-mono uppercase"
            />
            <p className="text-xs text-zinc-500 mt-1">
              Bu kod kuponla eşleştirilecek ve kullanım takibi yapılacak
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-zinc-400 mb-2">Instagram Kullanıcı Adı</label>
            <div className="flex items-center">
              <span className="px-3 py-2 bg-zinc-700 border border-r-0 border-zinc-700 rounded-l-lg text-zinc-400">@</span>
              <input
                type="text"
                value={formData.instagramHandle.replace('@', '')}
                onChange={(e) => setFormData(p => ({ ...p, instagramHandle: e.target.value.replace('@', '') }))}
                placeholder="kullaniciadi"
                className="w-full px-4 py-2 bg-zinc-800 border border-zinc-700 rounded-r-lg text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-zinc-400 mb-2">Komisyon Tipi *</label>
              <select
                value={formData.commissionType}
                onChange={(e) => setFormData(p => ({ ...p, commissionType: e.target.value }))}
                className="w-full px-4 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-white"
              >
                <option value="percentage">Yüzde (%)</option>
                <option value="per_use">Kullanım Başına (TL)</option>
                <option value="fixed_total">Sabit Toplam (TL)</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-zinc-400 mb-2">Komisyon Değeri *</label>
              <input
                type="number"
                value={formData.commissionValue}
                onChange={(e) => setFormData(p => ({ ...p, commissionValue: e.target.value }))}
                placeholder={formData.commissionType === 'percentage' ? '10' : '50'}
                className="w-full px-4 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-white"
              />
            </div>
          </div>

          <div className="border-t border-zinc-700 pt-4 mt-4">
            <h4 className="text-sm font-medium text-zinc-300 mb-3">Müşteri İndirimi</h4>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-zinc-400 mb-2">İndirim Tipi</label>
                <select
                  value={formData.discountType}
                  onChange={(e) => setFormData(p => ({ ...p, discountType: e.target.value }))}
                  className="w-full px-4 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-white"
                >
                  <option value="percentage">Yüzde (%)</option>
                  <option value="fixed">Sabit Tutar (TL)</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-zinc-400 mb-2">İndirim Değeri</label>
                <input
                  type="number"
                  value={formData.discountValue}
                  onChange={(e) => setFormData(p => ({ ...p, discountValue: e.target.value }))}
                  placeholder={formData.discountType === 'percentage' ? '10' : '50'}
                  className="w-full px-4 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-white"
                />
              </div>
            </div>
            <p className="text-xs text-zinc-500 mt-2">
              Influencer kodu kullanıldığında müşterinin alacağı indirim
            </p>
          </div>

          <div className="bg-zinc-800/50 rounded-lg p-4 text-sm text-zinc-400">
            <p className="font-medium text-zinc-300 mb-2">Komisyon Hesaplama:</p>
            <ul className="space-y-1 text-xs">
              <li>• <strong>Yüzde:</strong> Her siparişten belirtilen yüzde kadar kazanç</li>
              <li>• <strong>Kullanım Başına:</strong> Kod her kullanıldığında sabit tutar</li>
              <li>• <strong>Sabit Toplam:</strong> Tüm dönem için tek seferlik ödeme</li>
            </ul>
          </div>

          <div className="flex items-center gap-3">
            <input
              type="checkbox"
              id="influencer-active"
              checked={formData.isActive}
              onChange={(e) => setFormData(p => ({ ...p, isActive: e.target.checked }))}
              className="w-4 h-4 rounded bg-zinc-800 border-zinc-700"
            />
            <label htmlFor="influencer-active" className="text-sm text-zinc-400">
              Aktif (Kod kullanılabilir)
            </label>
          </div>

          {influencer && (
            <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-zinc-400">Güncel Komisyon Kazancı</span>
                <span className="text-lg font-semibold text-emerald-400">
                  {formatPrice(influencer.totalCommissionEarned || 0)}
                </span>
              </div>
              <div className="flex items-center justify-between mt-2">
                <span className="text-sm text-zinc-400">Kullanım Sayısı</span>
                <span className="text-lg font-semibold text-white">
                  {influencer.usageCount || 0}
                </span>
              </div>
              {influencer.isPaid && (
                <div className="mt-2 text-xs text-emerald-400 flex items-center gap-1">
                  <Check className="w-3 h-3" /> Ödendi olarak işaretlendi
                </div>
              )}
            </div>
          )}
        </div>

        <div className="p-6 border-t border-zinc-800 flex items-center justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 text-zinc-400 hover:text-white transition-colors"
          >
            İptal
          </button>
          <button
            onClick={handleSubmit}
            disabled={isSaving || !formData.name || !formData.code || !formData.commissionValue}
            className="flex items-center gap-2 px-6 py-2 bg-white text-black rounded-lg hover:bg-zinc-200 transition-colors disabled:opacity-50"
          >
            {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
            {influencer ? 'Güncelle' : 'Oluştur'}
          </button>
        </div>
      </div>
    </div>
  );
}

function CouponModal({ 
  coupon, 
  onClose, 
  onSave, 
  isSaving 
}: { 
  coupon: any; 
  onClose: () => void; 
  onSave: (coupon: any) => void;
  isSaving: boolean;
}) {
  const [formData, setFormData] = useState({
    code: coupon?.code || '',
    description: coupon?.description || '',
    discountType: coupon?.discountType || 'percentage',
    discountValue: coupon?.discountValue || '',
    minOrderAmount: coupon?.minOrderAmount || '',
    maxDiscount: coupon?.maxDiscount || '',
    usageLimit: coupon?.usageLimit || '',
    perUserLimit: coupon?.perUserLimit || '',
    freeShipping: coupon?.freeShipping ?? false,
    appliesToShipping: coupon?.appliesToShipping ?? false,
    startsAt: coupon?.startsAt ? new Date(coupon.startsAt).toISOString().split('T')[0] : '',
    expiresAt: coupon?.expiresAt ? new Date(coupon.expiresAt).toISOString().split('T')[0] : '',
    isActive: coupon?.isActive ?? true,
  });

  const handleSubmit = () => {
    onSave({
      ...(coupon?.id && { id: coupon.id }),
      ...formData,
      discountValue: formData.discountValue,
      minOrderAmount: formData.minOrderAmount || null,
      maxDiscount: formData.maxDiscount || null,
      usageLimit: formData.usageLimit ? parseInt(formData.usageLimit) : null,
      perUserLimit: formData.perUserLimit ? parseInt(formData.perUserLimit) : null,
      startsAt: formData.startsAt ? new Date(formData.startsAt) : null,
      expiresAt: formData.expiresAt ? new Date(formData.expiresAt) : null,
    });
  };

  return (
    <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
      <div className="bg-zinc-900 rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b border-zinc-800 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-white">
            {coupon ? 'Kuponu Düzenle' : 'Yeni Kupon Oluştur'}
          </h3>
          <button onClick={onClose} className="text-zinc-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-zinc-400 mb-2">Kupon Kodu *</label>
              <input
                type="text"
                value={formData.code}
                onChange={(e) => setFormData(p => ({ ...p, code: e.target.value.toUpperCase() }))}
                placeholder="SUMMER20"
                className="w-full px-4 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-white font-mono uppercase"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-zinc-400 mb-2">Açıklama</label>
              <input
                type="text"
                value={formData.description}
                onChange={(e) => setFormData(p => ({ ...p, description: e.target.value }))}
                placeholder="Yaz indirimi"
                className="w-full px-4 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-zinc-400 mb-2">İndirim Tipi *</label>
              <select
                value={formData.discountType}
                onChange={(e) => setFormData(p => ({ ...p, discountType: e.target.value }))}
                className="w-full px-4 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-white"
              >
                <option value="percentage">Yüzde (%)</option>
                <option value="fixed">Sabit Tutar (TL)</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-zinc-400 mb-2">İndirim Değeri *</label>
              <input
                type="number"
                value={formData.discountValue}
                onChange={(e) => setFormData(p => ({ ...p, discountValue: e.target.value }))}
                placeholder={formData.discountType === 'percentage' ? '20' : '100'}
                className="w-full px-4 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-zinc-400 mb-2">Min. Sipariş Tutarı</label>
              <input
                type="number"
                value={formData.minOrderAmount}
                onChange={(e) => setFormData(p => ({ ...p, minOrderAmount: e.target.value }))}
                placeholder="500"
                className="w-full px-4 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-white"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-zinc-400 mb-2">Max. İndirim (TL)</label>
              <input
                type="number"
                value={formData.maxDiscount}
                onChange={(e) => setFormData(p => ({ ...p, maxDiscount: e.target.value }))}
                placeholder="200"
                className="w-full px-4 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-white"
              />
            </div>
          </div>

          <div className="bg-zinc-800/50 border border-zinc-700/50 rounded-lg p-4 space-y-3">
            <p className="text-sm font-medium text-zinc-300 flex items-center gap-2">
              <Truck className="w-4 h-4" />
              Kargo Seçenekleri
            </p>
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={formData.freeShipping}
                onChange={(e) => setFormData(p => ({ ...p, freeShipping: e.target.checked }))}
                className="w-4 h-4 rounded bg-zinc-800 border-zinc-600"
              />
              <div>
                <span className="text-sm text-white">Ücretsiz Kargo</span>
                <p className="text-xs text-zinc-500">Bu kupon kullanıldığında kargo ücretsiz olur</p>
              </div>
            </label>
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={formData.appliesToShipping}
                onChange={(e) => setFormData(p => ({ ...p, appliesToShipping: e.target.checked }))}
                className="w-4 h-4 rounded bg-zinc-800 border-zinc-600"
              />
              <div>
                <span className="text-sm text-white">Kargo Dahil İndirim</span>
                <p className="text-xs text-zinc-500">İndirim kargo tutarını da kapsasın</p>
              </div>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-zinc-400 mb-2">Kullanım Limiti</label>
              <input
                type="number"
                value={formData.usageLimit}
                onChange={(e) => setFormData(p => ({ ...p, usageLimit: e.target.value }))}
                placeholder="100"
                className="w-full px-4 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-white"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-zinc-400 mb-2">Kişi Başı Limit</label>
              <input
                type="number"
                value={formData.perUserLimit}
                onChange={(e) => setFormData(p => ({ ...p, perUserLimit: e.target.value }))}
                placeholder="1"
                className="w-full px-4 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-zinc-400 mb-2">Başlangıç Tarihi</label>
              <input
                type="date"
                value={formData.startsAt}
                onChange={(e) => setFormData(p => ({ ...p, startsAt: e.target.value }))}
                className="w-full px-4 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-white"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-zinc-400 mb-2">Bitiş Tarihi</label>
              <input
                type="date"
                value={formData.expiresAt}
                onChange={(e) => setFormData(p => ({ ...p, expiresAt: e.target.value }))}
                className="w-full px-4 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-white"
              />
            </div>
          </div>

          <label className="flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={formData.isActive}
              onChange={(e) => setFormData(p => ({ ...p, isActive: e.target.checked }))}
              className="w-5 h-5 rounded bg-zinc-800 border-zinc-700 text-white"
            />
            <span className="text-sm text-white">Kupon Aktif</span>
          </label>
        </div>

        <div className="p-6 border-t border-zinc-800 flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 text-zinc-400 hover:text-white transition-colors"
          >
            İptal
          </button>
          <button
            onClick={handleSubmit}
            disabled={isSaving || !formData.code || !formData.discountValue}
            className="flex items-center gap-2 px-6 py-2 bg-white text-black rounded-lg hover:bg-zinc-200 transition-colors disabled:opacity-50"
          >
            {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
            {coupon ? 'Güncelle' : 'Oluştur'}
          </button>
        </div>
      </div>
    </div>
  );
}

function DatabasePanel() {
  const queryClient = useQueryClient();
  const [confirmCode, setConfirmCode] = useState('');
  const [clearingTable, setClearingTable] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [showClearAllModal, setShowClearAllModal] = useState(false);
  const [clearAllCode, setClearAllCode] = useState('');

  const { data: dbStats, isLoading, refetch } = useQuery<{
    orders: number;
    cartItems: number;
    pendingPayments: number;
    reviews: number;
    couponUsage: number;
  }>({
    queryKey: ['/api/admin/database/stats'],
  });

  const tables = [
    { id: 'orders', name: 'Siparişler', description: 'Tüm siparişler ve sipariş kalemleri', count: dbStats?.orders || 0, icon: ShoppingCart },
    { id: 'cart_items', name: 'Sepet Öğeleri', description: 'Tüm kullanıcıların sepetlerindeki ürünler', count: dbStats?.cartItems || 0, icon: Package },
    { id: 'pending_payments', name: 'Bekleyen Ödemeler', description: 'PayTR ödeme kayıtları', count: dbStats?.pendingPayments || 0, icon: Clock },
    { id: 'reviews', name: 'Yorumlar', description: 'Ürün değerlendirmeleri', count: dbStats?.reviews || 0, icon: MessageSquare },
    { id: 'coupon_usage', name: 'Kupon Kullanımları', description: 'Kupon kullanım geçmişi ve sayaçları', count: dbStats?.couponUsage || 0, icon: Tag },
  ];

  const handleClearTable = async (tableId: string) => {
    if (confirmCode !== 'SIFIRLA') {
      setMessage({ type: 'error', text: "Onay kodu hatalı. 'SIFIRLA' yazmalısınız." });
      return;
    }

    setClearingTable(tableId);
    setMessage(null);

    try {
      const res = await fetch(`/api/admin/database/clear/${tableId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmCode }),
        credentials: 'include',
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Hata oluştu');
      }

      setMessage({ type: 'success', text: `${data.deletedCount} kayıt silindi.` });
      setConfirmCode('');
      refetch();
      queryClient.invalidateQueries({ queryKey: ['/api/admin/stats'] });
    } catch (error: any) {
      setMessage({ type: 'error', text: error.message || 'Silme işlemi başarısız' });
    } finally {
      setClearingTable(null);
    }
  };

  const handleClearAllSales = async () => {
    if (clearAllCode !== 'TUM_SATISLARI_SIL') {
      setMessage({ type: 'error', text: "Onay kodu hatalı. 'TUM_SATISLARI_SIL' yazmalısınız." });
      return;
    }

    setClearingTable('all');
    setMessage(null);

    try {
      const res = await fetch('/api/admin/database/clear-all-sales', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmCode: clearAllCode }),
        credentials: 'include',
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Hata oluştu');
      }

      setMessage({ type: 'success', text: 'Tüm satış verileri silindi.' });
      setClearAllCode('');
      setShowClearAllModal(false);
      refetch();
      queryClient.invalidateQueries({ queryKey: ['/api/admin/stats'] });
    } catch (error: any) {
      setMessage({ type: 'error', text: error.message || 'Silme işlemi başarısız' });
    } finally {
      setClearingTable(null);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-8 h-8 animate-spin text-zinc-400" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold text-white">Veritabanı Yönetimi</h2>
          <p className="text-sm text-zinc-400 mt-1">
            Sipariş, sepet ve ciro verilerini sıfırlayın. Kullanıcılar, ürünler ve stoklar korunur.
          </p>
        </div>
        <button
          onClick={() => refetch()}
          className="flex items-center gap-2 px-4 py-2 bg-zinc-800 text-white rounded-lg hover:bg-zinc-700 transition-colors"
        >
          <RotateCcw className="w-4 h-4" />
          Yenile
        </button>
      </div>

      {message && (
        <div className={`p-4 rounded-lg ${message.type === 'success' ? 'bg-green-500/10 border border-green-500/30 text-green-400' : 'bg-red-500/10 border border-red-500/30 text-red-400'}`}>
          <div className="flex items-center gap-2">
            {message.type === 'success' ? <CheckCircle2 className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
            <span>{message.text}</span>
          </div>
        </div>
      )}

      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6">
        <h3 className="text-lg font-medium text-white mb-4 flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 text-amber-400" />
          Dikkat
        </h3>
        <p className="text-sm text-zinc-400 mb-4">
          Bu işlemler geri alınamaz. Silinen veriler kalıcı olarak kaybolur. İşlem yapmadan önce onay kodu girmeniz gerekir.
        </p>
        <div className="flex items-center gap-4">
          <div className="flex-1">
            <label className="block text-xs text-zinc-500 mb-1">Onay Kodu</label>
            <input
              type="text"
              value={confirmCode}
              onChange={(e) => setConfirmCode(e.target.value.toUpperCase())}
              placeholder="SIFIRLA yazın"
              className="w-full px-4 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-white placeholder:text-zinc-500"
            />
          </div>
        </div>
      </div>

      <div className="grid gap-4">
        {tables.map((table) => (
          <div key={table.id} className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-zinc-800 rounded-lg flex items-center justify-center">
                <table.icon className="w-6 h-6 text-zinc-400" />
              </div>
              <div>
                <h4 className="font-medium text-white">{table.name}</h4>
                <p className="text-sm text-zinc-400">{table.description}</p>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <div className="text-right">
                <span className="text-2xl font-bold text-white">{table.count.toLocaleString('tr-TR')}</span>
                <p className="text-xs text-zinc-500">kayıt</p>
              </div>
              <button
                onClick={() => handleClearTable(table.id)}
                disabled={clearingTable !== null || table.count === 0}
                className="flex items-center gap-2 px-4 py-2 bg-red-500/10 border border-red-500/30 text-red-400 rounded-lg hover:bg-red-500/20 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {clearingTable === table.id ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Trash2 className="w-4 h-4" />
                )}
                Sıfırla
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="bg-red-500/5 border border-red-500/20 rounded-xl p-6">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-medium text-red-400 flex items-center gap-2">
              <AlertTriangle className="w-5 h-5" />
              Tüm Satış Verilerini Sil
            </h3>
            <p className="text-sm text-zinc-400 mt-1">
              Siparişler, sepetler, bekleyen ödemeler ve kupon kullanımları tek seferde silinir.
            </p>
          </div>
          <button
            onClick={() => setShowClearAllModal(true)}
            className="px-6 py-3 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors font-medium"
          >
            Tümünü Sil
          </button>
        </div>
      </div>

      {/* Clear All Modal */}
      {showClearAllModal && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl w-full max-w-md">
            <div className="p-6 border-b border-zinc-800">
              <h3 className="text-xl font-semibold text-white flex items-center gap-2">
                <AlertTriangle className="w-6 h-6 text-red-400" />
                Tüm Satış Verilerini Sil
              </h3>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-sm text-zinc-400">
                Bu işlem aşağıdaki verileri kalıcı olarak silecek:
              </p>
              <ul className="text-sm text-zinc-400 list-disc list-inside space-y-1">
                <li>Tüm siparişler ve sipariş kalemleri</li>
                <li>Tüm sepet öğeleri</li>
                <li>Tüm bekleyen ödemeler</li>
                <li>Tüm kupon kullanım kayıtları</li>
              </ul>
              <div className="pt-4">
                <label className="block text-sm text-zinc-400 mb-2">
                  Onaylamak için <span className="text-red-400 font-mono">TUM_SATISLARI_SIL</span> yazın:
                </label>
                <input
                  type="text"
                  value={clearAllCode}
                  onChange={(e) => setClearAllCode(e.target.value.toUpperCase())}
                  placeholder="TUM_SATISLARI_SIL"
                  className="w-full px-4 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-white placeholder:text-zinc-500 font-mono"
                />
              </div>
            </div>
            <div className="p-6 border-t border-zinc-800 flex justify-end gap-3">
              <button
                onClick={() => {
                  setShowClearAllModal(false);
                  setClearAllCode('');
                }}
                className="px-4 py-2 text-zinc-400 hover:text-white transition-colors"
              >
                İptal
              </button>
              <button
                onClick={handleClearAllSales}
                disabled={clearingTable !== null || clearAllCode !== 'TUM_SATISLARI_SIL'}
                className="flex items-center gap-2 px-6 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {clearingTable === 'all' && <Loader2 className="w-4 h-4 animate-spin" />}
                Tümünü Sil
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SettingsPanel() {
  const [settings, setSettings] = useState({
    smtp_host: '',
    smtp_port: '587',
    smtp_user: '',
    smtp_pass: '',
    smtp_secure: 'false',
    admin_email: '',
    site_url: '',
    featured_collection_enabled: 'false',
    featured_collection_category_id: '',
    featured_collection_title: '',
    featured_collection_subtitle: '',
  });

  const { data: allCategories = [] } = useQuery<Array<{ id: string; name: string; slug: string }>>({
    queryKey: ['/api/categories'],
    queryFn: async () => {
      const res = await fetch('/api/categories');
      if (!res.ok) throw new Error('Failed to fetch categories');
      return res.json();
    },
  });
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [testEmail, setTestEmail] = useState('');
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const { data: savedSettings, isLoading } = useQuery<{
    smtp_host?: string;
    smtp_port?: string;
    smtp_user?: string;
    smtp_pass?: string;
    smtp_secure?: string;
    admin_email?: string;
    site_url?: string;
    featured_collection_enabled?: string;
    featured_collection_category_id?: string;
    featured_collection_title?: string;
    featured_collection_subtitle?: string;
  }>({
    queryKey: ['/api/admin/settings'],
  });

  useEffect(() => {
    if (savedSettings) {
      setSettings(prev => ({
        ...prev,
        ...savedSettings,
      }));
      if (savedSettings.admin_email) {
        setTestEmail(savedSettings.admin_email);
      }
    }
  }, [savedSettings]);

  const handleSave = async () => {
    setIsSaving(true);
    setMessage(null);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
        credentials: 'include',
      });
      if (res.ok) {
        setMessage({ type: 'success', text: 'Ayarlar kaydedildi!' });
      } else {
        const data = await res.json();
        setMessage({ type: 'error', text: data.error || 'Ayarlar kaydedilemedi' });
      }
    } catch (err) {
      setMessage({ type: 'error', text: 'Bir hata oluştu' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleTestEmail = async () => {
    if (!testEmail) return;
    setIsTesting(true);
    setMessage(null);
    try {
      const res = await fetch('/api/admin/settings/test-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: testEmail }),
        credentials: 'include',
      });
      const data = await res.json();
      if (res.ok) {
        setMessage({ type: 'success', text: 'Test e-postası gönderildi!' });
      } else {
        setMessage({ type: 'error', text: data.error || 'Test e-postası gönderilemedi' });
      }
    } catch (err) {
      setMessage({ type: 'error', text: 'Bir hata oluştu' });
    } finally {
      setIsTesting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-white" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-white">Ayarlar</h2>
        <p className="text-zinc-400">E-posta ve sistem ayarlarını yönetin</p>
      </div>

      <BizimHesapCollectionSettings />

      {message && (
        <div className={`flex items-center gap-2 p-4 rounded-lg ${
          message.type === 'success' ? 'bg-green-500/10 border border-green-500/30 text-green-400' : 'bg-red-500/10 border border-red-500/30 text-red-400'
        }`}>
          {message.type === 'success' ? <CheckCircle2 className="w-5 h-5" /> : <XCircle className="w-5 h-5" />}
          {message.text}
        </div>
      )}

      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6">
        <div className="flex items-center gap-3 mb-6">
          <div className="p-2 bg-zinc-800 rounded-lg">
            <Server className="w-5 h-5 text-white" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-white">SMTP Ayarları</h3>
            <p className="text-sm text-zinc-400">E-posta gönderimi için SMTP sunucu yapılandırması</p>
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-zinc-400 mb-2">SMTP Sunucu</label>
            <input
              type="text"
              value={settings.smtp_host}
              onChange={(e) => setSettings(s => ({ ...s, smtp_host: e.target.value }))}
              placeholder="mail.example.com"
              className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-lg text-white focus:border-white transition-colors"
              data-testid="input-smtp-host"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-zinc-400 mb-2">Port</label>
            <input
              type="text"
              value={settings.smtp_port}
              onChange={(e) => setSettings(s => ({ ...s, smtp_port: e.target.value }))}
              placeholder="587"
              className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-lg text-white focus:border-white transition-colors"
              data-testid="input-smtp-port"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-zinc-400 mb-2">Kullanıcı Adı (E-posta)</label>
            <input
              type="text"
              value={settings.smtp_user}
              onChange={(e) => setSettings(s => ({ ...s, smtp_user: e.target.value }))}
              placeholder="no-reply@example.com"
              className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-lg text-white focus:border-white transition-colors"
              data-testid="input-smtp-user"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-zinc-400 mb-2">Şifre</label>
            <input
              type="password"
              value={settings.smtp_pass}
              onChange={(e) => setSettings(s => ({ ...s, smtp_pass: e.target.value }))}
              placeholder="••••••••"
              className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-lg text-white focus:border-white transition-colors"
              data-testid="input-smtp-pass"
            />
          </div>
          <div className="md:col-span-2">
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.smtp_secure === 'true'}
                onChange={(e) => setSettings(s => ({ ...s, smtp_secure: e.target.checked ? 'true' : 'false' }))}
                className="w-5 h-5 rounded bg-zinc-800 border-zinc-700"
              />
              <span className="text-sm text-white">SSL/TLS Kullan (Port 465 için)</span>
            </label>
          </div>
        </div>
      </div>

      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6">
        <div className="flex items-center gap-3 mb-6">
          <div className="p-2 bg-zinc-800 rounded-lg">
            <Mail className="w-5 h-5 text-white" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-white">Bildirim Ayarları</h3>
            <p className="text-sm text-zinc-400">Sipariş bildirimleri için admin e-posta adresi</p>
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-zinc-400 mb-2">Admin E-posta</label>
            <input
              type="email"
              value={settings.admin_email}
              onChange={(e) => setSettings(s => ({ ...s, admin_email: e.target.value }))}
              placeholder="admin@example.com"
              className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-lg text-white focus:border-white transition-colors"
              data-testid="input-admin-email"
            />
            <p className="text-xs text-zinc-500 mt-1">Yeni sipariş bildirimleri bu adrese gönderilir</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-zinc-400 mb-2">Site URL</label>
            <input
              type="text"
              value={settings.site_url}
              onChange={(e) => setSettings(s => ({ ...s, site_url: e.target.value }))}
              placeholder="https://hank.com.tr"
              className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-lg text-white focus:border-white transition-colors"
              data-testid="input-site-url"
            />
            <p className="text-xs text-zinc-500 mt-1">E-postalardaki bağlantılar için kullanılır</p>
          </div>
        </div>
      </div>

      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6">
        <div className="flex items-center gap-3 mb-6">
          <div className="p-2 bg-zinc-800 rounded-lg">
            <Send className="w-5 h-5 text-white" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-white">Test E-postası</h3>
            <p className="text-sm text-zinc-400">SMTP ayarlarınızı test edin</p>
          </div>
        </div>

        <div className="flex gap-3">
          <input
            type="email"
            value={testEmail}
            onChange={(e) => setTestEmail(e.target.value)}
            placeholder="test@example.com"
            className="flex-1 px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-lg text-white focus:border-white transition-colors"
            data-testid="input-test-email"
          />
          <button
            onClick={handleTestEmail}
            disabled={isTesting || !testEmail}
            className="flex items-center gap-2 px-6 py-3 bg-zinc-800 text-white rounded-lg hover:bg-zinc-700 transition-colors disabled:opacity-50"
            data-testid="button-send-test"
          >
            {isTesting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            Test Gönder
          </button>
        </div>
      </div>

      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6">
        <div className="flex items-center gap-3 mb-6">
          <div className="p-2 bg-zinc-800 rounded-lg">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-white">Anasayfa Öne Çıkan Koleksiyon</h3>
            <p className="text-sm text-zinc-400">"Popüler Ürünler" bölümünün üzerinde gösterilecek kampanya koleksiyonu</p>
          </div>
        </div>

        <div className="space-y-4">
          <label className="flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.featured_collection_enabled === 'true'}
              onChange={(e) => setSettings(s => ({ ...s, featured_collection_enabled: e.target.checked ? 'true' : 'false' }))}
              className="w-5 h-5 rounded bg-zinc-800 border-zinc-700"
              data-testid="checkbox-featured-collection-enabled"
            />
            <span className="text-sm text-white font-medium">Bu bölümü anasayfada göster</span>
          </label>

          <div>
            <label className="block text-sm font-medium text-zinc-400 mb-2">Kategori</label>
            <select
              value={settings.featured_collection_category_id}
              onChange={(e) => setSettings(s => ({ ...s, featured_collection_category_id: e.target.value }))}
              className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-lg text-white focus:border-white transition-colors"
              data-testid="select-featured-collection-category"
            >
              <option value="">— Kategori seçin —</option>
              {allCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>{cat.name}</option>
              ))}
            </select>
            <p className="text-xs text-zinc-500 mt-1">Seçilen kategoriden ilk 8 ürün gösterilir</p>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-zinc-400 mb-2">Başlık</label>
              <input
                type="text"
                value={settings.featured_collection_title}
                onChange={(e) => setSettings(s => ({ ...s, featured_collection_title: e.target.value }))}
                placeholder="KIŞ KOLEKSİYONU"
                className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-lg text-white focus:border-white transition-colors"
                data-testid="input-featured-collection-title"
              />
              <p className="text-xs text-zinc-500 mt-1">Boş bırakılırsa kategori adı kullanılır</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-zinc-400 mb-2">Üst Başlık (küçük yazı)</label>
              <input
                type="text"
                value={settings.featured_collection_subtitle}
                onChange={(e) => setSettings(s => ({ ...s, featured_collection_subtitle: e.target.value }))}
                placeholder="Sezonun En İyileri"
                className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-lg text-white focus:border-white transition-colors"
                data-testid="input-featured-collection-subtitle"
              />
              <p className="text-xs text-zinc-500 mt-1">Başlığın üzerinde küçük etiket olarak görünür</p>
            </div>
          </div>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          onClick={handleSave}
          disabled={isSaving}
          className="flex items-center gap-2 px-8 py-3 bg-white text-black rounded-lg hover:bg-zinc-200 transition-colors disabled:opacity-50 font-medium"
          data-testid="button-save-settings"
        >
          {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
          Ayarları Kaydet
        </button>
      </div>
    </div>
  );
}

function DealersPanel() {
  const queryClient = useQueryClient();
  const [showModal, setShowModal] = useState(false);
  const [editingDealer, setEditingDealer] = useState<Dealer | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const { data: dealers = [], isLoading } = useQuery<Dealer[]>({
    queryKey: ['admin', 'dealers'],
    queryFn: async () => {
      const res = await fetch('/api/admin/dealers', { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch dealers');
      return res.json();
    }
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/admin/dealers/${id}`, {
        method: 'DELETE',
        credentials: 'include'
      });
      if (!res.ok) throw new Error('Delete failed');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'dealers'] });
    }
  });

  const filteredDealers = dealers.filter(d =>
    d.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    d.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (d.contactPerson || '').toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-zinc-500" />
          <input
            type="text"
            placeholder="Bayi ara..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-white placeholder:text-zinc-500 focus:border-white transition-colors"
            data-testid="input-dealer-search"
          />
        </div>
        <button
          onClick={() => { setEditingDealer(null); setShowModal(true); }}
          className="flex items-center gap-2 px-4 py-2 bg-white text-black rounded-lg hover:bg-zinc-200 transition-colors font-medium"
          data-testid="button-add-dealer"
        >
          <Plus className="w-4 h-4" />
          Yeni Bayi
        </button>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="w-8 h-8 animate-spin text-zinc-400" />
        </div>
      ) : (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
          <table className="w-full">
            <thead className="bg-zinc-800/50">
              <tr>
                <th className="px-6 py-4 text-left text-sm font-medium text-zinc-400">Bayi Adı</th>
                <th className="px-6 py-4 text-left text-sm font-medium text-zinc-400">Yetkili Kişi</th>
                <th className="px-6 py-4 text-left text-sm font-medium text-zinc-400">İletişim</th>
                <th className="px-6 py-4 text-left text-sm font-medium text-zinc-400">Durum</th>
                <th className="px-6 py-4 text-right text-sm font-medium text-zinc-400">İşlemler</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {filteredDealers.map((dealer) => (
                <tr key={dealer.id} className="hover:bg-zinc-800/30 transition-colors">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-zinc-800 flex items-center justify-center">
                        <Building2 className="w-5 h-5 text-zinc-400" />
                      </div>
                      <div>
                        <p className="font-medium text-white">{dealer.name}</p>
                        {dealer.address && (
                          <p className="text-xs text-zinc-500 flex items-center gap-1 mt-1">
                            <MapPin className="w-3 h-3" />
                            {dealer.address.substring(0, 40)}...
                          </p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-zinc-300">{dealer.contactPerson || '-'}</td>
                  <td className="px-6 py-4">
                    <div className="space-y-1">
                      <p className="text-sm text-zinc-300 flex items-center gap-1">
                        <Mail className="w-3 h-3" />
                        {dealer.email}
                      </p>
                      <p className="text-sm text-zinc-400 flex items-center gap-1">
                        <Phone className="w-3 h-3" />
                        {dealer.phone}
                      </p>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <span className={`px-2 py-1 text-xs font-medium rounded-full ${
                      dealer.status === 'active' 
                        ? 'bg-emerald-500/20 text-emerald-400' 
                        : 'bg-zinc-500/20 text-zinc-400'
                    }`}>
                      {dealer.status === 'active' ? 'Aktif' : 'Pasif'}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        onClick={() => { setEditingDealer(dealer); setShowModal(true); }}
                        className="p-2 text-zinc-400 hover:text-white hover:bg-zinc-800 rounded-lg transition-colors"
                        data-testid={`button-edit-dealer-${dealer.id}`}
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => {
                          if (confirm('Bu bayiyi silmek istediğinize emin misiniz?')) {
                            deleteMutation.mutate(dealer.id);
                          }
                        }}
                        className="p-2 text-zinc-400 hover:text-red-400 hover:bg-zinc-800 rounded-lg transition-colors"
                        data-testid={`button-delete-dealer-${dealer.id}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredDealers.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-zinc-500">
                    {searchQuery ? 'Bayi bulunamadı' : 'Henüz bayi eklenmemiş'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {showModal && (
        <DealerModal
          dealer={editingDealer}
          onClose={() => { setShowModal(false); setEditingDealer(null); }}
          onSuccess={() => {
            setShowModal(false);
            setEditingDealer(null);
            queryClient.invalidateQueries({ queryKey: ['admin', 'dealers'] });
          }}
        />
      )}
    </div>
  );
}

function DealerModal({ 
  dealer, 
  onClose, 
  onSuccess 
}: { 
  dealer: Dealer | null; 
  onClose: () => void; 
  onSuccess: () => void;
}) {
  const [formData, setFormData] = useState({
    name: dealer?.name || '',
    email: dealer?.email || '',
    phone: dealer?.phone || '',
    contactPerson: dealer?.contactPerson || '',
    address: dealer?.address || '',
    status: dealer?.status || 'active',
    notes: dealer?.notes || ''
  });
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async () => {
    if (!formData.name || !formData.email || !formData.phone || !formData.contactPerson) {
      alert('Lütfen zorunlu alanları doldurun');
      return;
    }

    setIsLoading(true);
    try {
      const url = dealer ? `/api/admin/dealers/${dealer.id}` : '/api/admin/dealers';
      const res = await fetch(url, {
        method: dealer ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(formData)
      });

      if (!res.ok) throw new Error('Save failed');
      onSuccess();
    } catch (error) {
      console.error('Error saving dealer:', error);
      alert('Bayi kaydedilemedi');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl w-full max-w-lg">
        <div className="p-6 border-b border-zinc-800 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-white">
            {dealer ? 'Bayi Düzenle' : 'Yeni Bayi Ekle'}
          </h3>
          <button onClick={onClose} className="text-zinc-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <label className="block text-sm font-medium text-zinc-400 mb-2">Bayi Adı *</label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData(f => ({ ...f, name: e.target.value }))}
                className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-lg text-white focus:border-white transition-colors"
                placeholder="Örn: ABC Spor Mağazası"
                data-testid="input-dealer-name"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-zinc-400 mb-2">E-posta *</label>
              <input
                type="email"
                value={formData.email}
                onChange={(e) => setFormData(f => ({ ...f, email: e.target.value }))}
                className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-lg text-white focus:border-white transition-colors"
                placeholder="bayi@email.com"
                data-testid="input-dealer-email"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-zinc-400 mb-2">Telefon *</label>
              <input
                type="text"
                value={formData.phone}
                onChange={(e) => setFormData(f => ({ ...f, phone: e.target.value }))}
                className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-lg text-white focus:border-white transition-colors"
                placeholder="0532 123 45 67"
                data-testid="input-dealer-phone"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-zinc-400 mb-2">Yetkili Kişi *</label>
              <input
                type="text"
                value={formData.contactPerson}
                onChange={(e) => setFormData(f => ({ ...f, contactPerson: e.target.value }))}
                className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-lg text-white focus:border-white transition-colors"
                placeholder="Ahmet Yılmaz"
                data-testid="input-dealer-contact"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-zinc-400 mb-2">Durum</label>
              <select
                value={formData.status}
                onChange={(e) => setFormData(f => ({ ...f, status: e.target.value }))}
                className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-lg text-white focus:border-white transition-colors"
                data-testid="select-dealer-status"
              >
                <option value="active">Aktif</option>
                <option value="inactive">Pasif</option>
              </select>
            </div>
            <div className="col-span-2">
              <label className="block text-sm font-medium text-zinc-400 mb-2">Adres</label>
              <textarea
                value={formData.address}
                onChange={(e) => setFormData(f => ({ ...f, address: e.target.value }))}
                rows={2}
                className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-lg text-white focus:border-white transition-colors resize-none"
                placeholder="Tam adres"
                data-testid="input-dealer-address"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-sm font-medium text-zinc-400 mb-2">Notlar</label>
              <textarea
                value={formData.notes}
                onChange={(e) => setFormData(f => ({ ...f, notes: e.target.value }))}
                rows={2}
                className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-lg text-white focus:border-white transition-colors resize-none"
                placeholder="Özel notlar..."
                data-testid="input-dealer-notes"
              />
            </div>
          </div>
        </div>

        <div className="p-6 border-t border-zinc-800 flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 text-zinc-400 hover:text-white transition-colors"
          >
            İptal
          </button>
          <button
            onClick={handleSubmit}
            disabled={isLoading}
            className="flex items-center gap-2 px-6 py-2 bg-white text-black rounded-lg hover:bg-zinc-200 transition-colors disabled:opacity-50 font-medium"
            data-testid="button-save-dealer"
          >
            {isLoading && <Loader2 className="w-4 h-4 animate-spin" />}
            {dealer ? 'Güncelle' : 'Kaydet'}
          </button>
        </div>
      </div>
    </div>
  );
}

function QuotesPanel() {
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editQuoteId, setEditQuoteId] = useState<string | null>(null);

  const { data: quotes = [], isLoading } = useQuery<Quote[]>({
    queryKey: ['admin', 'quotes'],
    queryFn: async () => {
      const res = await fetch('/api/admin/quotes', { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch quotes');
      return res.json();
    }
  });

  const { data: dealers = [] } = useQuery<Dealer[]>({
    queryKey: ['admin', 'dealers'],
    queryFn: async () => {
      const res = await fetch('/api/admin/dealers', { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch dealers');
      return res.json();
    }
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/admin/quotes/${id}`, {
        method: 'DELETE',
        credentials: 'include'
      });
      if (!res.ok) throw new Error('Delete failed');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'quotes'] });
    }
  });

  const statusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const res = await fetch(`/api/admin/quotes/${id}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ status })
      });
      if (!res.ok) throw new Error('Status update failed');
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'quotes'] });
    },
    onError: () => {
      alert('Durum güncellenirken hata oluştu');
    }
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'draft': return { label: 'Taslak', color: 'bg-zinc-500/20 text-zinc-400' };
      case 'sent': return { label: 'Gönderildi', color: 'bg-blue-500/20 text-blue-400' };
      case 'accepted': return { label: 'Kabul Edildi', color: 'bg-emerald-500/20 text-emerald-400' };
      case 'rejected': return { label: 'Reddedildi', color: 'bg-red-500/20 text-red-400' };
      case 'expired': return { label: 'Süresi Doldu', color: 'bg-yellow-500/20 text-yellow-400' };
      default: return { label: status, color: 'bg-zinc-500/20 text-zinc-400' };
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold text-white">Teklifler</h3>
          <p className="text-sm text-zinc-400">Bayi tekliflerini yönetin</p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          disabled={dealers.length === 0}
          className="flex items-center gap-2 px-4 py-2 bg-white text-black rounded-lg hover:bg-zinc-200 transition-colors font-medium disabled:opacity-50"
          data-testid="button-create-quote"
        >
          <Plus className="w-4 h-4" />
          Yeni Teklif
        </button>
      </div>

      {dealers.length === 0 && (
        <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-lg p-4 flex items-center gap-3">
          <AlertTriangle className="w-5 h-5 text-yellow-400" />
          <div>
            <p className="text-yellow-400 font-medium">Önce bayi eklemeniz gerekiyor</p>
            <p className="text-sm text-yellow-400/70">Teklif oluşturmak için en az bir bayi tanımlanmalıdır.</p>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="w-8 h-8 animate-spin text-zinc-400" />
        </div>
      ) : (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
          <table className="w-full">
            <thead className="bg-zinc-800/50">
              <tr>
                <th className="px-6 py-4 text-left text-sm font-medium text-zinc-400">Teklif No</th>
                <th className="px-6 py-4 text-left text-sm font-medium text-zinc-400">Bayi</th>
                <th className="px-6 py-4 text-left text-sm font-medium text-zinc-400">Durum</th>
                <th className="px-6 py-4 text-left text-sm font-medium text-zinc-400">Geçerlilik</th>
                <th className="px-6 py-4 text-right text-sm font-medium text-zinc-400">Toplam</th>
                <th className="px-6 py-4 text-right text-sm font-medium text-zinc-400">İşlemler</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {quotes.map((quote) => {
                const status = getStatusBadge(quote.status);
                return (
                  <tr key={quote.id} className="hover:bg-zinc-800/30 transition-colors">
                    <td className="px-6 py-4">
                      <p className="font-mono text-white">{quote.quoteNumber}</p>
                      <p className="text-xs text-zinc-500">
                        {new Date(quote.createdAt).toLocaleDateString('tr-TR')}
                      </p>
                    </td>
                    <td className="px-6 py-4">
                      <p className="text-white">{quote.dealer?.name || 'Bilinmeyen'}</p>
                      {quote.dealer?.contactPerson && (
                        <p className="text-xs text-zinc-500">{quote.dealer.contactPerson}</p>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <span className={`px-2 py-1 text-xs font-medium rounded-full ${status.color}`}>
                        {status.label}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-zinc-400">
                      {quote.validUntil 
                        ? new Date(quote.validUntil).toLocaleDateString('tr-TR')
                        : '-'
                      }
                    </td>
                    <td className="px-6 py-4 text-right">
                      <p className="font-semibold text-white">
                        {parseFloat(quote.grandTotal).toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺
                      </p>
                      <p className="text-xs text-zinc-500">{quote.itemCount || 0} ürün</p>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-1">
                        {quote.status !== 'accepted' && quote.status !== 'rejected' && (
                          <>
                            <button
                              onClick={() => {
                                if (confirm('Bu teklifi kabul etmek istediğinize emin misiniz? Stoktan düşülecektir.')) {
                                  statusMutation.mutate({ id: quote.id, status: 'accepted' });
                                }
                              }}
                              disabled={statusMutation.isPending}
                              className="p-2 text-zinc-400 hover:text-emerald-400 hover:bg-emerald-400/10 rounded-lg transition-colors"
                              title="Kabul Et"
                              data-testid={`button-accept-quote-${quote.id}`}
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => {
                                if (confirm('Bu teklifi reddetmek istediğinize emin misiniz?')) {
                                  statusMutation.mutate({ id: quote.id, status: 'rejected' });
                                }
                              }}
                              disabled={statusMutation.isPending}
                              className="p-2 text-zinc-400 hover:text-red-400 hover:bg-red-400/10 rounded-lg transition-colors"
                              title="Reddet"
                              data-testid={`button-reject-quote-${quote.id}`}
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </>
                        )}
                        {quote.status === 'draft' && (
                          <button
                            onClick={() => setEditQuoteId(quote.id)}
                            className="p-2 text-zinc-400 hover:text-blue-400 hover:bg-blue-400/10 rounded-lg transition-colors"
                            title="Düzenle"
                            data-testid={`button-edit-quote-${quote.id}`}
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          onClick={() => setLocation(`/toov-admin/quotes/${quote.id}`)}
                          className="p-2 text-zinc-400 hover:text-white hover:bg-zinc-800 rounded-lg transition-colors"
                          data-testid={`button-view-quote-${quote.id}`}
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => {
                            if (confirm('Bu teklifi silmek istediğinize emin misiniz?')) {
                              deleteMutation.mutate(quote.id);
                            }
                          }}
                          className="p-2 text-zinc-400 hover:text-red-400 hover:bg-zinc-800 rounded-lg transition-colors"
                          data-testid={`button-delete-quote-${quote.id}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {quotes.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-zinc-500">
                    Henüz teklif oluşturulmamış
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {(showCreateModal || editQuoteId) && (
        <CreateQuoteModal
          dealers={dealers}
          editQuoteId={editQuoteId}
          onClose={() => { setShowCreateModal(false); setEditQuoteId(null); }}
          onSuccess={() => {
            setShowCreateModal(false);
            setEditQuoteId(null);
            queryClient.invalidateQueries({ queryKey: ['admin', 'quotes'] });
          }}
        />
      )}
    </div>
  );
}

export function CreateQuoteModal({ 
  dealers, 
  editQuoteId,
  onClose, 
  onSuccess 
}: { 
  dealers: Dealer[]; 
  editQuoteId?: string | null;
  onClose: () => void; 
  onSuccess: () => void;
}) {
  const isEdit = !!editQuoteId;
  const [selectedDealerId, setSelectedDealerId] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<Array<{
    productId: string;
    variantId: string | null;
    productName: string;
    productSku: string | null;
    productImage: string | null;
    variantDetails: string | null;
    quantity: number;
    unitPrice: string;
    discountPercent: number;
  }>>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingQuote, setIsLoadingQuote] = useState(isEdit);
  const [showProductSelector, setShowProductSelector] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [productVariantsMap, setProductVariantsMap] = useState<Record<string, ProductVariant[]>>({});

  // Load existing quote when editing
  useEffect(() => {
    if (!isEdit || !editQuoteId) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/admin/quotes/${editQuoteId}`, { credentials: 'include' });
        if (!res.ok) throw new Error('Quote fetch failed');
        const q = await res.json();
        if (cancelled) return;
        setSelectedDealerId(q.dealerId || '');
        setValidUntil(q.validUntil ? q.validUntil.slice(0, 10) : '');
        setPaymentTerms(q.paymentTerms || '');
        setNotes(q.notes || '');
        const loadedItems = (q.items || []).map((it: any) => ({
          productId: it.productId,
          variantId: it.variantId || null,
          productName: it.productName,
          productSku: it.productSku || null,
          productImage: it.productImage || null,
          variantDetails: it.variantDetails || null,
          quantity: it.quantity,
          unitPrice: String(it.unitPrice),
          discountPercent: parseFloat(it.discountPercent || '0'),
        }));
        setItems(loadedItems);
        // Pre-fetch variants for items that have variants
        const uniqueProductIds = Array.from(new Set(loadedItems.map((i: any) => i.productId))) as string[];
        await Promise.all(uniqueProductIds.map(async (pid) => {
          try {
            const r = await fetch(`/api/products/${pid}/variants`, { credentials: 'include' });
            if (r.ok) {
              const variants = await r.json();
              setProductVariantsMap(prev => ({ ...prev, [pid]: variants }));
            }
          } catch {}
        }));
      } catch (e) {
        console.error('Edit quote load error:', e);
        alert('Teklif yüklenemedi');
        onClose();
      } finally {
        if (!cancelled) setIsLoadingQuote(false);
      }
    })();
    return () => { cancelled = true; };
  }, [isEdit, editQuoteId]);

  const { data: products = [] } = useQuery<Product[]>({
    queryKey: ['admin', 'products'],
    queryFn: async () => {
      const res = await fetch('/api/admin/products', { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch products');
      return res.json();
    }
  });

  const fetchVariants = async (productId: string) => {
    if (productVariantsMap[productId]) return productVariantsMap[productId];
    try {
      const res = await fetch(`/api/products/${productId}/variants`, { credentials: 'include' });
      if (res.ok) {
        const variants = await res.json();
        setProductVariantsMap(prev => ({ ...prev, [productId]: variants }));
        return variants as ProductVariant[];
      }
    } catch {}
    return [];
  };

  const addProduct = async (product: Product) => {
    await fetchVariants(product.id);
    setItems(prev => [...prev, {
      productId: product.id,
      variantId: null,
      productName: product.name,
      productSku: product.sku || null,
      productImage: product.images?.[0] || null,
      variantDetails: null,
      quantity: 1,
      unitPrice: product.basePrice,
      discountPercent: 0
    }]);
    setShowProductSelector(false);
  };

  const handleVariantChange = (index: number, variantId: string) => {
    const item = items[index];
    const variants = productVariantsMap[item.productId] || [];
    const variant = variants.find(v => v.id === variantId);
    if (variant) {
      const variantDetails = `${variant.size || ''}${variant.size && variant.color ? ' / ' : ''}${variant.color || ''}`;
      const variantSku = (variant as any).sku;
      const updated = [...items];
      updated[index] = {
        ...updated[index],
        variantId: variant.id,
        variantDetails,
        productSku: variantSku || item.productSku,
        unitPrice: variant.price,
      };
      setItems(updated);
    }
  };

  const removeItem = (index: number) => {
    setItems(items.filter((_, i) => i !== index));
  };

  const updateItem = (index: number, field: string, value: any) => {
    const updated = [...items];
    updated[index] = { ...updated[index], [field]: value };
    setItems(updated);
  };

  const calculateSubtotal = () => {
    return items.reduce((sum, item) => sum + parseFloat(item.unitPrice) * item.quantity, 0);
  };

  const calculateDiscount = () => {
    return items.reduce((sum, item) => {
      const lineSubtotal = parseFloat(item.unitPrice) * item.quantity;
      return sum + lineSubtotal * (item.discountPercent / 100);
    }, 0);
  };

  const calculateTotal = () => calculateSubtotal() - calculateDiscount();

  const handleSubmit = async () => {
    if (!selectedDealerId) {
      alert('Lütfen bir bayi seçin');
      return;
    }
    if (items.length === 0) {
      alert('Lütfen en az bir ürün ekleyin');
      return;
    }

    setIsLoading(true);
    try {
      const url = isEdit ? `/api/admin/quotes/${editQuoteId}` : '/api/admin/quotes';
      const method = isEdit ? 'PUT' : 'POST';
      const body: any = {
        dealerId: selectedDealerId,
        validUntil: validUntil || null,
        paymentTerms: paymentTerms || null,
        notes: notes || null,
        includesVat: true,
        items
      };
      if (!isEdit) body.status = 'draft';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(body)
      });

      if (!res.ok) throw new Error('Save failed');
      onSuccess();
    } catch (error) {
      console.error('Error saving quote:', error);
      alert(isEdit ? 'Teklif güncellenemedi' : 'Teklif oluşturulamadı');
    } finally {
      setIsLoading(false);
    }
  };

  const filteredProducts = products.filter(p => p.isActive && (
    !productSearch || 
    p.name.toLowerCase().includes(productSearch.toLowerCase()) ||
    (p.sku && p.sku.toLowerCase().includes(productSearch.toLowerCase()))
  ));

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 overflow-y-auto">
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl w-full max-w-5xl my-8 flex flex-col max-h-[92vh] shadow-2xl">
        <div className="p-6 border-b border-zinc-800 flex items-center justify-between shrink-0">
          <div>
            <h3 className="text-xl font-bold text-white">{isEdit ? 'Teklifi Düzenle' : 'Yeni Teklif Oluştur'}</h3>
            <p className="text-sm text-zinc-500 mt-1">{isEdit ? 'Değişiklikler kaydedilecektir' : 'Teklif taslak olarak kaydedilecektir'}</p>
          </div>
          <button onClick={onClose} className="p-2 text-zinc-400 hover:text-white hover:bg-zinc-800 rounded-lg transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6 overflow-y-auto flex-1">
          {isLoadingQuote && (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin text-zinc-400" />
              <span className="ml-3 text-zinc-400 text-sm">Teklif yükleniyor...</span>
            </div>
          )}
          <div className="bg-zinc-800/30 border border-zinc-800 rounded-xl p-5">
            <h4 className="text-sm font-semibold text-white mb-4 uppercase tracking-wider">Teklif Bilgileri</h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1.5">Bayi *</label>
                <select
                  value={selectedDealerId}
                  onChange={(e) => setSelectedDealerId(e.target.value)}
                  className="w-full px-3 py-2.5 bg-zinc-800 border border-zinc-700 rounded-lg text-white text-sm focus:border-white focus:ring-1 focus:ring-white/20 transition-all"
                  data-testid="select-quote-dealer"
                >
                  <option value="">Bayi Seçin</option>
                  {dealers.filter(d => d.status === 'active').map(dealer => (
                    <option key={dealer.id} value={dealer.id}>{dealer.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1.5">Geçerlilik Tarihi</label>
                <input
                  type="date"
                  value={validUntil}
                  onChange={(e) => setValidUntil(e.target.value)}
                  className="w-full px-3 py-2.5 bg-zinc-800 border border-zinc-700 rounded-lg text-white text-sm focus:border-white focus:ring-1 focus:ring-white/20 transition-all"
                  data-testid="input-quote-valid-until"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1.5">Ödeme Koşulları</label>
                <select
                  value={paymentTerms}
                  onChange={(e) => setPaymentTerms(e.target.value)}
                  className="w-full px-3 py-2.5 bg-zinc-800 border border-zinc-700 rounded-lg text-white text-sm focus:border-white focus:ring-1 focus:ring-white/20 transition-all"
                  data-testid="select-quote-payment-terms"
                >
                  <option value="">Seçin</option>
                  <option value="cash">Peşin Ödeme</option>
                  <option value="credit_card">Kredi Kartı</option>
                  <option value="eft">Havale / EFT</option>
                  <option value="net15">15 Gün Vadeli</option>
                  <option value="net30">30 Gün Vadeli</option>
                  <option value="net45">45 Gün Vadeli</option>
                  <option value="net60">60 Gün Vadeli</option>
                  <option value="net90">90 Gün Vadeli</option>
                  <option value="installment_3">3 Taksit</option>
                  <option value="installment_6">6 Taksit</option>
                  <option value="installment_9">9 Taksit</option>
                  <option value="installment_12">12 Taksit</option>
                </select>
              </div>
            </div>
          </div>

          <div className="bg-zinc-800/30 border border-zinc-800 rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h4 className="text-sm font-semibold text-white uppercase tracking-wider">Ürünler</h4>
                {items.length > 0 && (
                  <p className="text-xs text-zinc-500 mt-0.5">{items.length} kalem eklendi</p>
                )}
              </div>
              <button
                onClick={() => { setShowProductSelector(true); setProductSearch(''); }}
                className="flex items-center gap-2 px-4 py-2 text-sm bg-white text-black rounded-lg hover:bg-zinc-200 transition-colors font-semibold shadow-lg shadow-white/5"
                data-testid="button-add-product-to-quote"
              >
                <Plus className="w-4 h-4" />
                Ürün Ekle
              </button>
            </div>

            {items.length > 0 ? (
              <div className="space-y-3">
                {items.map((item, index) => {
                  const lineSubtotal = parseFloat(item.unitPrice) * item.quantity;
                  const discount = lineSubtotal * (item.discountPercent / 100);
                  const lineTotal = lineSubtotal - discount;
                  const variants = productVariantsMap[item.productId] || [];

                  return (
                    <div key={index} className="bg-zinc-800/60 border border-zinc-700/50 rounded-xl p-4 group hover:border-zinc-600 transition-colors">
                      <div className="flex items-start gap-4">
                        <div className="shrink-0">
                          {item.productImage ? (
                            <img src={item.productImage} alt="" className="w-14 h-14 object-cover rounded-lg border border-zinc-700" />
                          ) : (
                            <div className="w-14 h-14 bg-zinc-700 rounded-lg flex items-center justify-center">
                              <Package className="w-5 h-5 text-zinc-500" />
                            </div>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="text-white font-medium text-sm truncate">{item.productName}</p>
                              {item.productSku && (
                                <p className="text-[11px] text-zinc-500 font-mono mt-0.5">{item.productSku}</p>
                              )}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <p className="text-white font-bold text-sm whitespace-nowrap">
                                {lineTotal.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺
                              </p>
                              <button
                                onClick={() => removeItem(index)}
                                className="p-1.5 text-zinc-500 hover:text-red-400 hover:bg-red-400/10 rounded-lg opacity-0 group-hover:opacity-100 transition-all"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-3 mt-3">
                            {variants.length > 0 && (
                              <div className="flex items-center gap-1.5">
                                <label className="text-[11px] text-zinc-500 uppercase tracking-wider">Beden</label>
                                <select
                                  value={item.variantId || ''}
                                  onChange={(e) => handleVariantChange(index, e.target.value)}
                                  className="px-2 py-1 bg-zinc-700 border border-zinc-600 rounded-md text-white text-xs focus:border-white transition-colors min-w-[90px]"
                                >
                                  <option value="">Seçin</option>
                                  {variants.map(v => (
                                    <option key={v.id} value={v.id}>
                                      {v.size}{v.color ? ` / ${v.color}` : ''} ({v.stock} stok)
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}
                            <div className="flex items-center gap-1.5">
                              <label className="text-[11px] text-zinc-500 uppercase tracking-wider">Adet</label>
                              <input
                                type="number"
                                min="1"
                                value={item.quantity}
                                onChange={(e) => updateItem(index, 'quantity', parseInt(e.target.value) || 1)}
                                className="w-16 px-2 py-1 text-center bg-zinc-700 border border-zinc-600 rounded-md text-white text-xs focus:border-white transition-colors"
                              />
                            </div>
                            <div className="flex items-center gap-1.5">
                              <label className="text-[11px] text-zinc-500 uppercase tracking-wider">Fiyat</label>
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={item.unitPrice}
                                onChange={(e) => updateItem(index, 'unitPrice', e.target.value)}
                                className="w-24 px-2 py-1 text-right bg-zinc-700 border border-zinc-600 rounded-md text-white text-xs focus:border-white transition-colors"
                              />
                            </div>
                            <div className="flex items-center gap-1.5">
                              <label className="text-[11px] text-zinc-500 uppercase tracking-wider">İskonto %</label>
                              <input
                                type="number"
                                min="0"
                                max="100"
                                value={item.discountPercent}
                                onChange={(e) => updateItem(index, 'discountPercent', parseFloat(e.target.value) || 0)}
                                className="w-14 px-2 py-1 text-center bg-zinc-700 border border-zinc-600 rounded-md text-white text-xs focus:border-white transition-colors"
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}

                <button
                  onClick={() => { setShowProductSelector(true); setProductSearch(''); }}
                  className="w-full flex items-center justify-center gap-2 py-3 border border-dashed border-zinc-700 rounded-xl text-zinc-500 hover:text-white hover:border-zinc-500 transition-colors text-sm"
                >
                  <Plus className="w-4 h-4" />
                  Daha Fazla Ürün Ekle
                </button>

                <div className="bg-zinc-900/80 border border-zinc-700 rounded-xl p-4 mt-2">
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span className="text-zinc-400">Ara Toplam</span>
                      <span className="text-white">{calculateSubtotal().toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺</span>
                    </div>
                    {calculateDiscount() > 0 && (
                      <div className="flex justify-between text-sm">
                        <span className="text-emerald-400">Toplam İskonto</span>
                        <span className="text-emerald-400">-{calculateDiscount().toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺</span>
                      </div>
                    )}
                    <div className="border-t border-zinc-700 pt-2 flex justify-between">
                      <span className="text-white font-bold">Genel Toplam</span>
                      <span className="text-white font-bold text-lg">{calculateTotal().toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺</span>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="border border-dashed border-zinc-700 rounded-xl p-10 text-center">
                <Package className="w-10 h-10 text-zinc-600 mx-auto mb-3" />
                <p className="text-zinc-500 text-sm">Henüz ürün eklenmedi</p>
                <p className="text-zinc-600 text-xs mt-1">Yukarıdaki "Ürün Ekle" butonunu kullanın</p>
              </div>
            )}
          </div>

          <div className="bg-zinc-800/30 border border-zinc-800 rounded-xl p-5">
            <label className="block text-xs font-medium text-zinc-400 mb-1.5">Notlar</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              className="w-full px-3 py-2.5 bg-zinc-800 border border-zinc-700 rounded-lg text-white text-sm focus:border-white focus:ring-1 focus:ring-white/20 transition-all resize-none"
              placeholder="Teklif ile ilgili özel notlar..."
              data-testid="input-quote-notes"
            />
          </div>
        </div>

        <div className="p-6 border-t border-zinc-800 flex items-center justify-between shrink-0 bg-zinc-900/80">
          <div className="text-sm text-zinc-500">
            {items.length > 0 && (
              <span>Toplam: <strong className="text-white">{calculateTotal().toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺</strong></span>
            )}
          </div>
          <div className="flex gap-3">
            <button
              onClick={onClose}
              className="px-5 py-2.5 text-zinc-400 hover:text-white border border-zinc-700 rounded-lg hover:border-zinc-500 transition-colors text-sm"
            >
              İptal
            </button>
            <button
              onClick={handleSubmit}
              disabled={isLoading || !selectedDealerId || items.length === 0}
              className="flex items-center gap-2 px-6 py-2.5 bg-white text-black rounded-lg hover:bg-zinc-200 transition-colors disabled:opacity-50 font-semibold text-sm shadow-lg shadow-white/10"
              data-testid="button-submit-quote"
            >
              {isLoading && <Loader2 className="w-4 h-4 animate-spin" />}
              {isEdit ? 'Değişiklikleri Kaydet' : 'Taslak Olarak Kaydet'}
            </button>
          </div>
        </div>
      </div>

      {showProductSelector && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[60] p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl w-full max-w-2xl max-h-[80vh] flex flex-col shadow-2xl">
            <div className="p-5 border-b border-zinc-800">
              <div className="flex items-center justify-between mb-3">
                <h4 className="font-bold text-white text-lg">Ürün Seç</h4>
                <button onClick={() => setShowProductSelector(false)} className="p-2 text-zinc-400 hover:text-white hover:bg-zinc-800 rounded-lg transition-colors">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                <input
                  type="text"
                  placeholder="Ürün adı veya kodu ile ara..."
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 bg-zinc-800 border border-zinc-700 rounded-lg text-white text-sm focus:border-white focus:ring-1 focus:ring-white/20 transition-all"
                  data-testid="input-quote-product-search"
                  autoFocus
                />
              </div>
              {filteredProducts.length > 0 && (
                <p className="text-xs text-zinc-500 mt-2">{filteredProducts.length} ürün bulundu</p>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              <div className="grid gap-2">
                {filteredProducts.map(product => (
                  <button
                    key={product.id}
                    onClick={() => addProduct(product)}
                    className="flex items-center gap-3 p-3 bg-zinc-800/60 hover:bg-zinc-700/60 border border-zinc-700/50 hover:border-zinc-600 rounded-xl transition-all text-left group"
                  >
                    {product.images?.[0] ? (
                      <img src={product.images[0]} alt="" className="w-14 h-14 object-cover rounded-lg border border-zinc-700" />
                    ) : (
                      <div className="w-14 h-14 bg-zinc-700 rounded-lg flex items-center justify-center">
                        <Package className="w-5 h-5 text-zinc-500" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-white font-medium text-sm truncate">{product.name}</p>
                      <div className="flex items-center gap-2 mt-0.5">
                        {product.sku && (
                          <span className="text-[11px] text-zinc-500 font-mono bg-zinc-700/50 px-1.5 py-0.5 rounded">{product.sku}</span>
                        )}
                        <span className="text-xs text-zinc-400">
                          {parseFloat(product.basePrice).toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺
                        </span>
                      </div>
                      {product.availableSizes?.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {product.availableSizes.map(size => (
                            <span key={size} className="text-[10px] text-zinc-500 bg-zinc-700/50 px-1.5 py-0.5 rounded">
                              {size}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <Plus className="w-5 h-5 text-zinc-500 group-hover:text-white transition-colors shrink-0" />
                  </button>
                ))}
                {filteredProducts.length === 0 && (
                  <div className="text-center py-10">
                    <Search className="w-8 h-8 text-zinc-600 mx-auto mb-3" />
                    <p className="text-zinc-500 text-sm">Ürün bulunamadı</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function QuoteDetailModal({ 
  quoteId, 
  onClose 
}: { 
  quoteId: string; 
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  
  const { data: quote, isLoading } = useQuery<Quote & { items: QuoteItem[] }>({
    queryKey: ['admin', 'quote', quoteId],
    queryFn: async () => {
      const res = await fetch(`/api/admin/quotes/${quoteId}`, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch quote');
      return res.json();
    }
  });

  const updateStatusMutation = useMutation({
    mutationFn: async (status: string) => {
      const res = await fetch(`/api/admin/quotes/${quoteId}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ status })
      });
      if (!res.ok) throw new Error('Update failed');
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'quote', quoteId] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'quotes'] });
    },
    onError: () => {
      alert('Durum güncellenirken hata oluştu');
    }
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'draft': return { label: 'Taslak', color: 'bg-zinc-500/20 text-zinc-400' };
      case 'sent': return { label: 'Gönderildi', color: 'bg-blue-500/20 text-blue-400' };
      case 'accepted': return { label: 'Kabul Edildi', color: 'bg-emerald-500/20 text-emerald-400' };
      case 'rejected': return { label: 'Reddedildi', color: 'bg-red-500/20 text-red-400' };
      case 'expired': return { label: 'Süresi Doldu', color: 'bg-yellow-500/20 text-yellow-400' };
      default: return { label: status, color: 'bg-zinc-500/20 text-zinc-400' };
    }
  };

  const paymentTermsLabel = (terms: string | null) => {
    switch (terms) {
      case 'cash': return 'Peşin Ödeme';
      case 'credit_card': return 'Kredi Kartı';
      case 'eft': return 'Havale / EFT';
      case 'net15': return '15 Gün Vadeli';
      case 'net30': return '30 Gün Vadeli';
      case 'net45': return '45 Gün Vadeli';
      case 'net60': return '60 Gün Vadeli';
      case 'net90': return '90 Gün Vadeli';
      case 'installment_3': return '3 Taksit';
      case 'installment_6': return '6 Taksit';
      case 'installment_9': return '9 Taksit';
      case 'installment_12': return '12 Taksit';
      default: return terms || '-';
    }
  };

  if (isLoading || !quote) {
    return (
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
        <Loader2 className="w-8 h-8 animate-spin text-white" />
      </div>
    );
  }

  const status = getStatusBadge(quote.status);

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 overflow-y-auto">
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl w-full max-w-3xl my-8">
        <div className="p-6 border-b border-zinc-800 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-semibold text-white">Teklif Detayı</h3>
            <p className="text-sm text-zinc-400 font-mono">{quote.quoteNumber}</p>
          </div>
          <button onClick={onClose} className="text-zinc-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          <div className="grid grid-cols-2 gap-6">
            <div className="bg-zinc-800/50 rounded-lg p-4">
              <p className="text-sm text-zinc-400 mb-1">Bayi</p>
              <p className="text-white font-medium">{quote.dealer?.name || 'Bilinmeyen'}</p>
              {quote.dealer?.contactPerson && (
                <p className="text-sm text-zinc-400">{quote.dealer.contactPerson}</p>
              )}
              {quote.dealer?.email && (
                <p className="text-sm text-zinc-500">{quote.dealer.email}</p>
              )}
            </div>
            <div className="bg-zinc-800/50 rounded-lg p-4 space-y-2">
              <div className="flex justify-between">
                <span className="text-sm text-zinc-400">Durum</span>
                <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${status.color}`}>
                  {status.label}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-zinc-400">Oluşturulma</span>
                <span className="text-sm text-white">
                  {new Date(quote.createdAt).toLocaleDateString('tr-TR')}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-zinc-400">Geçerlilik</span>
                <span className="text-sm text-white">
                  {quote.validUntil ? new Date(quote.validUntil).toLocaleDateString('tr-TR') : '-'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-zinc-400">Ödeme</span>
                <span className="text-sm text-white">{paymentTermsLabel(quote.paymentTerms)}</span>
              </div>
            </div>
          </div>

          <div>
            <h4 className="text-sm font-medium text-zinc-400 mb-3">Ürünler</h4>
            <div className="border border-zinc-800 rounded-lg overflow-hidden">
              <table className="w-full">
                <thead className="bg-zinc-800/50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-zinc-400">Ürün</th>
                    <th className="px-4 py-3 text-center text-xs font-medium text-zinc-400">Beden</th>
                    <th className="px-4 py-3 text-center text-xs font-medium text-zinc-400">Adet</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-zinc-400">Birim</th>
                    <th className="px-4 py-3 text-center text-xs font-medium text-zinc-400">İskonto</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-zinc-400">Toplam</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800">
                  {quote.items?.map((item) => (
                    <tr key={item.id}>
                      <td className="px-4 py-3">
                        <p className="text-white text-sm">{item.productName}</p>
                        {item.productSku && (
                          <p className="text-xs text-zinc-500 font-mono">{item.productSku}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center text-sm text-zinc-300">
                        {item.variantDetails || '-'}
                      </td>
                      <td className="px-4 py-3 text-center text-white text-sm">{item.quantity}</td>
                      <td className="px-4 py-3 text-right text-white text-sm">
                        {parseFloat(item.unitPrice).toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺
                      </td>
                      <td className="px-4 py-3 text-center text-zinc-400 text-sm">
                        {parseFloat(item.discountPercent) > 0 ? `%${item.discountPercent}` : '-'}
                      </td>
                      <td className="px-4 py-3 text-right text-white text-sm font-medium">
                        {parseFloat(item.lineTotal).toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-zinc-800/30">
                  <tr>
                    <td colSpan={5} className="px-4 py-3 text-right text-white font-semibold">
                      Genel Toplam:
                    </td>
                    <td className="px-4 py-3 text-right text-white font-bold text-lg">
                      {parseFloat(quote.grandTotal).toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {quote.notes && (
            <div>
              <h4 className="text-sm font-medium text-zinc-400 mb-2">Notlar</h4>
              <p className="text-zinc-300 text-sm bg-zinc-800/50 rounded-lg p-3">{quote.notes}</p>
            </div>
          )}

          <div>
            <h4 className="text-sm font-medium text-zinc-400 mb-3">Durum Değiştir</h4>
            <div className="flex flex-wrap gap-2">
              {['draft', 'sent', 'accepted', 'rejected', 'expired'].map((s) => {
                const st = getStatusBadge(s);
                return (
                  <button
                    key={s}
                    onClick={() => updateStatusMutation.mutate(s)}
                    disabled={quote.status === s}
                    className={`px-3 py-1.5 text-sm rounded-lg transition-colors ${
                      quote.status === s 
                        ? 'bg-white text-black' 
                        : 'bg-zinc-800 text-zinc-400 hover:text-white hover:bg-zinc-700'
                    }`}
                  >
                    {st.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="p-6 border-t border-zinc-800 flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-6 py-2 text-zinc-400 hover:text-white transition-colors"
          >
            Kapat
          </button>
        </div>
      </div>
    </div>
  );
}

function AIDescriptionsPanel({ products, categories }: { products: Product[], categories: Category[] }) {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [descriptionMode, setDescriptionMode] = useState<'empty' | 'overwrite'>('empty');
  const [selectedStyle, setSelectedStyle] = useState<string>('energetic');
  const [isGenerating, setIsGenerating] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0, success: 0, failed: 0 });
  const [results, setResults] = useState<Array<{ name: string; success: boolean; message: string }>>([]);
  const queryClient = useQueryClient();

  const styles = [
    { value: 'professional', label: 'Profesyonel' },
    { value: 'energetic', label: 'Enerjik' },
    { value: 'minimal', label: 'Minimal' },
    { value: 'luxury', label: 'Lüks' },
    { value: 'sporty', label: 'Sportif' },
  ];

  const filteredProducts = products.filter(p => {
    const categoryMatch = selectedCategory === 'all' || 
      p.categoryId === selectedCategory || 
      (p.categoryIds && p.categoryIds.includes(selectedCategory));
    if (descriptionMode === 'empty') {
      return categoryMatch && (!p.description || p.description.trim() === '');
    }
    return categoryMatch;
  });

  const generateDescriptions = async () => {
    if (filteredProducts.length === 0) return;
    
    setIsGenerating(true);
    setProgress({ current: 0, total: filteredProducts.length, success: 0, failed: 0 });
    setResults([]);
    
    let successCount = 0;
    let failedCount = 0;
    const newResults: Array<{ name: string; success: boolean; message: string }> = [];

    for (let i = 0; i < filteredProducts.length; i++) {
      const product = filteredProducts[i];
      setProgress(prev => ({ ...prev, current: i + 1 }));
      
      try {
        const response = await fetch(`/api/admin/products/${product.id}/generate-description`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ style: selectedStyle }),
        });
        
        if (response.ok) {
          successCount++;
          newResults.push({ name: product.name, success: true, message: 'Açıklama oluşturuldu' });
        } else {
          failedCount++;
          newResults.push({ name: product.name, success: false, message: 'Hata oluştu' });
        }
      } catch (error) {
        failedCount++;
        newResults.push({ name: product.name, success: false, message: 'Bağlantı hatası' });
      }
      
      setProgress(prev => ({ ...prev, success: successCount, failed: failedCount }));
      setResults([...newResults]);
      
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    
    setIsGenerating(false);
    queryClient.invalidateQueries({ queryKey: ['/api/products'] });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-white flex items-center gap-2">
            <Wand2 className="w-6 h-6 text-amber-500" />
            AI Ürün Açıklamaları
          </h2>
          <p className="text-zinc-400 mt-1">Yapay zeka ile toplu ürün açıklaması oluşturun</p>
        </div>
      </div>

      <div className="bg-zinc-900 rounded-xl p-6 border border-zinc-800">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div>
            <label className="block text-sm font-medium text-zinc-300 mb-2">Kategori</label>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2 text-white"
              disabled={isGenerating}
            >
              <option value="all">Tüm Kategoriler</option>
              {categories.map(cat => (
                <option key={cat.id} value={cat.id}>{cat.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-zinc-300 mb-2">Açıklama Modu</label>
            <div className="flex gap-2">
              <label className={`flex-1 p-3 rounded-lg border cursor-pointer transition-colors ${
                descriptionMode === 'empty' 
                  ? 'bg-amber-600/20 border-amber-600 text-amber-400' 
                  : 'bg-zinc-800 border-zinc-700 text-zinc-400'
              }`}>
                <input
                  type="radio"
                  name="mode"
                  value="empty"
                  checked={descriptionMode === 'empty'}
                  onChange={() => setDescriptionMode('empty')}
                  className="sr-only"
                  disabled={isGenerating}
                />
                <span className="text-sm">Sadece Boşlar</span>
              </label>
              <label className={`flex-1 p-3 rounded-lg border cursor-pointer transition-colors ${
                descriptionMode === 'overwrite' 
                  ? 'bg-amber-600/20 border-amber-600 text-amber-400' 
                  : 'bg-zinc-800 border-zinc-700 text-zinc-400'
              }`}>
                <input
                  type="radio"
                  name="mode"
                  value="overwrite"
                  checked={descriptionMode === 'overwrite'}
                  onChange={() => setDescriptionMode('overwrite')}
                  className="sr-only"
                  disabled={isGenerating}
                />
                <span className="text-sm">Üzerine Yaz</span>
              </label>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-zinc-300 mb-2">Yazım Stili</label>
            <select
              value={selectedStyle}
              onChange={(e) => setSelectedStyle(e.target.value)}
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2 text-white"
              disabled={isGenerating}
            >
              {styles.map(style => (
                <option key={style.value} value={style.value}>{style.label}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-between">
          <p className="text-zinc-400">
            {filteredProducts.length} ürün seçildi
          </p>
          <button
            onClick={generateDescriptions}
            disabled={isGenerating || filteredProducts.length === 0}
            className="px-6 py-2 bg-gradient-to-r from-amber-600 to-amber-700 text-white rounded-lg font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                İşleniyor... ({progress.current}/{progress.total})
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                Açıklamaları Oluştur
              </>
            )}
          </button>
        </div>

        {isGenerating && (
          <div className="mt-6">
            <div className="h-2 bg-zinc-800 rounded-full overflow-hidden">
              <div 
                className="h-full bg-gradient-to-r from-amber-500 to-amber-600 transition-all duration-300"
                style={{ width: `${(progress.current / progress.total) * 100}%` }}
              />
            </div>
            <div className="flex justify-between text-sm mt-2">
              <span className="text-emerald-400">{progress.success} başarılı</span>
              <span className="text-red-400">{progress.failed} başarısız</span>
            </div>
          </div>
        )}

        {results.length > 0 && !isGenerating && (
          <div className="mt-6 max-h-64 overflow-y-auto space-y-2">
            {results.map((result, idx) => (
              <div 
                key={idx}
                className={`p-3 rounded-lg flex items-center gap-3 ${
                  result.success ? 'bg-emerald-500/10' : 'bg-red-500/10'
                }`}
              >
                {result.success ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 text-red-400 flex-shrink-0" />
                )}
                <span className="text-white text-sm truncate">{result.name}</span>
                <span className={`text-xs ml-auto ${result.success ? 'text-emerald-400' : 'text-red-400'}`}>
                  {result.message}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function AIChatbotPanel() {
  const [isGenerating, setIsGenerating] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [embeddingResult, setEmbeddingResult] = useState<{ ok: boolean; message: string; successCount?: number; failedCount?: number } | null>(null);
  const [stats, setStats] = useState<{ totalProducts: number; withEmbeddings: number; withAttributes: number; missingEmbeddings: number } | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const fetchStats = async () => {
    try {
      const response = await fetch('/api/admin/chatbot/stats', { credentials: 'include' });
      if (response.ok) {
        const data = await response.json();
        setStats(data);
      }
    } catch (error) {
      console.error('Stats fetch error:', error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, []);

  const generateEmbeddings = async () => {
    setIsGenerating(true);
    setEmbeddingResult(null);
    
    try {
      const response = await fetch('/api/admin/chatbot/generate-embeddings', {
        method: 'POST',
        credentials: 'include',
      });
      
      const data = await response.json();
      
      if (response.ok) {
        setEmbeddingResult({
          ok: true,
          message: data.message,
          successCount: data.successCount,
          failedCount: data.failedCount,
        });
      } else {
        setEmbeddingResult({
          ok: false,
          message: data.error || 'Bir hata oluştu',
        });
      }
    } catch (error) {
      setEmbeddingResult({
        ok: false,
        message: 'Bağlantı hatası',
      });
    } finally {
      setIsGenerating(false);
      fetchStats();
    }
  };

  const deleteAllEmbeddings = async () => {
    if (!confirm('Tüm embeddingları silmek istediğinize emin misiniz? Bu işlem geri alınamaz.')) {
      return;
    }
    
    setIsDeleting(true);
    try {
      const response = await fetch('/api/admin/chatbot/embeddings', {
        method: 'DELETE',
        credentials: 'include',
      });
      
      if (response.ok) {
        setEmbeddingResult({
          ok: true,
          message: 'Tüm embeddinglar silindi. Yeniden oluşturabilirsiniz.',
        });
      }
    } catch (error) {
      setEmbeddingResult({
        ok: false,
        message: 'Silme işlemi başarısız',
      });
    } finally {
      setIsDeleting(false);
      fetchStats();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-white flex items-center gap-2">
            <Bot className="w-6 h-6 text-amber-500" />
            AI Chatbot Yönetimi
          </h2>
          <p className="text-zinc-400 mt-1">Müşteri asistanı chatbot ayarları ve embedding yönetimi</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-zinc-900 rounded-xl p-6 border border-zinc-800">
          <div className="flex items-center gap-3 mb-2">
            <Package className="w-5 h-5 text-blue-400" />
            <span className="text-zinc-400">Toplam Ürün</span>
          </div>
          <p className="text-3xl font-bold text-white">
            {isLoading ? <Loader2 className="w-6 h-6 animate-spin" /> : stats?.totalProducts || 0}
          </p>
        </div>
        
        <div className="bg-zinc-900 rounded-xl p-6 border border-zinc-800">
          <div className="flex items-center gap-3 mb-2">
            <BrainCircuit className="w-5 h-5 text-emerald-400" />
            <span className="text-zinc-400">Embedding Var</span>
          </div>
          <p className="text-3xl font-bold text-emerald-400">
            {isLoading ? <Loader2 className="w-6 h-6 animate-spin" /> : stats?.withEmbeddings || 0}
          </p>
        </div>
        
        <div className="bg-zinc-900 rounded-xl p-6 border border-zinc-800">
          <div className="flex items-center gap-3 mb-2">
            <XCircle className="w-5 h-5 text-amber-400" />
            <span className="text-zinc-400">Embedding Eksik</span>
          </div>
          <p className="text-3xl font-bold text-amber-400">
            {isLoading ? <Loader2 className="w-6 h-6 animate-spin" /> : stats?.missingEmbeddings || 0}
          </p>
        </div>
        
        <div className="bg-zinc-900 rounded-xl p-6 border border-zinc-800">
          <div className="flex items-center gap-3 mb-2">
            <MessageSquare className="w-5 h-5 text-violet-400" />
            <span className="text-zinc-400">Chatbot Durumu</span>
          </div>
          <p className="text-lg font-bold text-emerald-400">Aktif</p>
        </div>
      </div>

      <div className="bg-zinc-900 rounded-xl p-6 border border-zinc-800">
        <h3 className="text-lg font-semibold text-white mb-4">Ürün Embedding Oluşturma</h3>
        <p className="text-zinc-400 mb-4">
          Chatbot'un ürünleri akıllı şekilde araması için tüm ürünlerin embedding vektörlerini oluşturun.
          Bu işlem ürün açıklamalarını analiz ederek anlamsal arama yapılmasını sağlar.
        </p>
        
        <div className="flex gap-3 flex-wrap">
          <button
            onClick={generateEmbeddings}
            disabled={isGenerating || isDeleting}
            className="px-6 py-3 bg-gradient-to-r from-amber-600 to-amber-700 text-white rounded-lg font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Embedding oluşturuluyor...
              </>
            ) : (
              <>
                <BrainCircuit className="w-5 h-5" />
                Tüm Ürünler için Embedding Oluştur
              </>
            )}
          </button>
          
          <button
            onClick={deleteAllEmbeddings}
            disabled={isGenerating || isDeleting || !stats?.withEmbeddings}
            className="px-6 py-3 bg-zinc-800 hover:bg-zinc-700 text-white rounded-lg font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 border border-zinc-700"
          >
            {isDeleting ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Siliniyor...
              </>
            ) : (
              <>
                <Trash2 className="w-5 h-5" />
                Tüm Embeddingları Sil
              </>
            )}
          </button>
          
          <button
            onClick={fetchStats}
            disabled={isLoading}
            className="px-4 py-3 bg-zinc-800 hover:bg-zinc-700 text-white rounded-lg font-medium disabled:opacity-50 flex items-center gap-2 border border-zinc-700"
          >
            <RefreshCw className={`w-5 h-5 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {embeddingResult && (
          <div className={`mt-4 p-4 rounded-lg ${embeddingResult.ok ? 'bg-emerald-500/10' : 'bg-red-500/10'}`}>
            <div className="flex items-center gap-2">
              {embeddingResult.ok ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              ) : (
                <XCircle className="w-5 h-5 text-red-400" />
              )}
              <span className={embeddingResult.ok ? 'text-emerald-400' : 'text-red-400'}>
                {embeddingResult.message}
              </span>
            </div>
          </div>
        )}
      </div>

      <div className="bg-zinc-900 rounded-xl p-6 border border-zinc-800">
        <h3 className="text-lg font-semibold text-white mb-4">Chatbot Nasıl Çalışır?</h3>
        <div className="space-y-4 text-zinc-400">
          <div className="flex gap-3">
            <div className="w-8 h-8 rounded-full bg-amber-600/20 flex items-center justify-center flex-shrink-0">
              <span className="text-amber-400 font-bold text-sm">1</span>
            </div>
            <div>
              <p className="text-white font-medium">Müşteri Sorusu</p>
              <p className="text-sm">Müşteri "siyah oversize tişört var mı?" gibi doğal dille soru sorar</p>
            </div>
          </div>
          <div className="flex gap-3">
            <div className="w-8 h-8 rounded-full bg-amber-600/20 flex items-center justify-center flex-shrink-0">
              <span className="text-amber-400 font-bold text-sm">2</span>
            </div>
            <div>
              <p className="text-white font-medium">Akıllı Arama</p>
              <p className="text-sm">AI, embedding vektörleri kullanarak en uygun ürünleri bulur</p>
            </div>
          </div>
          <div className="flex gap-3">
            <div className="w-8 h-8 rounded-full bg-amber-600/20 flex items-center justify-center flex-shrink-0">
              <span className="text-amber-400 font-bold text-sm">3</span>
            </div>
            <div>
              <p className="text-white font-medium">Kişiselleştirilmiş Yanıt</p>
              <p className="text-sm">GPT-4 ile hazırlanan yanıt ve ürün önerileri müşteriye sunulur</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// Size Charts Panel Component
interface SizeChartsPanelProps {
  categories: Category[];
}

interface SizeChart {
  id: string;
  categoryId: string;
  columns: string[];
  rows: string[][];
  category?: Category;
  createdAt: string;
  updatedAt: string;
}

function SizeChartsPanel({ categories }: SizeChartsPanelProps) {
  const [sizeCharts, setSizeCharts] = useState<SizeChart[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [editingChart, setEditingChart] = useState<SizeChart | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [columns, setColumns] = useState<string[]>(['Beden', 'Göğüs (cm)', 'Boy (cm)']);
  const [rows, setRows] = useState<string[][]>([]);
  const [isSaving, setIsSaving] = useState(false);

  const fetchSizeCharts = async () => {
    try {
      setIsLoading(true);
      const response = await fetch('/api/admin/size-charts', { credentials: 'include' });
      if (response.ok) {
        const data = await response.json();
        setSizeCharts(data);
      }
    } catch (error) {
      console.error('Error fetching size charts:', error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchSizeCharts();
  }, []);

  const openNewModal = () => {
    setEditingChart(null);
    setSelectedCategoryId('');
    setColumns(['Beden', 'Göğüs (cm)', 'Boy (cm)']);
    setRows([['S', '', ''], ['M', '', ''], ['L', '', ''], ['XL', '', '']]);
    setShowModal(true);
  };

  const openEditModal = (chart: SizeChart) => {
    setEditingChart(chart);
    setSelectedCategoryId(chart.categoryId);
    setColumns([...chart.columns]);
    setRows(chart.rows.map(row => [...row]));
    setShowModal(true);
  };

  const openCopyModal = (chart: SizeChart) => {
    setEditingChart(null);
    setSelectedCategoryId('');
    setColumns([...chart.columns]);
    setRows(chart.rows.map(row => [...row]));
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setEditingChart(null);
  };

  const addColumn = () => {
    setColumns([...columns, 'Yeni Ölçü (cm)']);
    setRows(rows.map(row => [...row, '']));
  };

  const removeColumn = (index: number) => {
    if (columns.length <= 2) return;
    setColumns(columns.filter((_, i) => i !== index));
    setRows(rows.map(row => row.filter((_, i) => i !== index)));
  };

  const updateColumn = (index: number, value: string) => {
    const newCols = [...columns];
    newCols[index] = value;
    setColumns(newCols);
  };

  const addRow = () => {
    setRows([...rows, columns.map(() => '')]);
  };

  const removeRow = (index: number) => {
    setRows(rows.filter((_, i) => i !== index));
  };

  const updateCell = (rowIndex: number, colIndex: number, value: string) => {
    const newRows = rows.map((row, ri) => 
      ri === rowIndex ? row.map((cell, ci) => ci === colIndex ? value : cell) : [...row]
    );
    setRows(newRows);
  };

  const handleSave = async () => {
    if (!selectedCategoryId) {
      alert('Lütfen bir kategori seçin');
      return;
    }

    setIsSaving(true);
    try {
      const url = editingChart 
        ? `/api/admin/size-charts/${editingChart.id}` 
        : '/api/admin/size-charts';
      
      const response = await fetch(url, {
        method: editingChart ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          categoryId: selectedCategoryId,
          columns,
          rows
        })
      });

      if (response.ok) {
        await fetchSizeCharts();
        closeModal();
      } else {
        const data = await response.json();
        alert(data.error || 'Kaydetme hatası');
      }
    } catch (error) {
      console.error('Error saving size chart:', error);
      alert('Kaydetme hatası');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Bu beden tablosunu silmek istediğinizden emin misiniz?')) return;
    
    try {
      const response = await fetch(`/api/admin/size-charts/${id}`, {
        method: 'DELETE',
        credentials: 'include'
      });
      
      if (response.ok) {
        await fetchSizeCharts();
      }
    } catch (error) {
      console.error('Error deleting size chart:', error);
    }
  };

  const categoriesWithoutChart = categories.filter(
    cat => !sizeCharts.some(sc => sc.categoryId === cat.id)
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-display text-white">Beden Tabloları</h2>
          <p className="text-muted-foreground mt-1">Kategori bazlı beden tabloları düzenleyin</p>
        </div>
        <button
          onClick={openNewModal}
          disabled={categoriesWithoutChart.length === 0}
          className="flex items-center gap-2 px-4 py-2 bg-white text-black rounded-lg font-medium hover:bg-white/90 transition-colors disabled:opacity-50"
        >
          <Plus className="w-4 h-4" />
          Yeni Beden Tablosu
        </button>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-8 h-8 animate-spin text-zinc-400" />
        </div>
      ) : sizeCharts.length === 0 ? (
        <div className="text-center py-20 bg-zinc-900/50 rounded-xl border border-zinc-800">
          <Ruler className="w-16 h-16 mx-auto text-zinc-600 mb-4" />
          <h3 className="text-xl font-medium text-white mb-2">Henüz beden tablosu yok</h3>
          <p className="text-muted-foreground mb-6">
            Kategori bazlı beden tabloları oluşturarak müşterilerinize yardımcı olun
          </p>
          <button
            onClick={openNewModal}
            className="px-6 py-3 bg-white text-black rounded-lg font-medium hover:bg-white/90 transition-colors"
          >
            İlk Beden Tablosunu Oluştur
          </button>
        </div>
      ) : (
        <div className="grid gap-6">
          {sizeCharts.map(chart => (
            <div key={chart.id} className="bg-zinc-900/50 rounded-xl border border-zinc-800 p-6">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-amber-500/20 flex items-center justify-center">
                    <Ruler className="w-5 h-5 text-amber-400" />
                  </div>
                  <div>
                    <h3 className="text-lg font-medium text-white">
                      {chart.category?.name || 'Bilinmeyen Kategori'}
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      {chart.columns.length} sütun, {chart.rows.length} satır
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => openEditModal(chart)}
                    className="p-2 bg-zinc-800 hover:bg-zinc-700 rounded-lg transition-colors"
                    title="Düzenle"
                  >
                    <Edit className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => openCopyModal(chart)}
                    disabled={categoriesWithoutChart.length === 0}
                    className="p-2 bg-zinc-800 hover:bg-zinc-700 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    title="Kopyala"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDelete(chart.id)}
                    className="p-2 bg-zinc-800 hover:bg-red-900/50 text-zinc-400 hover:text-red-400 rounded-lg transition-colors"
                    title="Sil"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-zinc-700">
                      {chart.columns.map((col, i) => (
                        <th key={i} className="text-left py-2 px-3 font-medium text-zinc-400">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {chart.rows.slice(0, 5).map((row, ri) => (
                      <tr key={ri} className="border-b border-zinc-800">
                        {row.map((cell, ci) => (
                          <td key={ci} className={`py-2 px-3 ${ci === 0 ? 'font-medium text-white' : 'text-zinc-400'}`}>
                            {cell || '-'}
                          </td>
                        ))}
                      </tr>
                    ))}
                    {chart.rows.length > 5 && (
                      <tr>
                        <td colSpan={chart.columns.length} className="py-2 px-3 text-center text-zinc-500">
                          +{chart.rows.length - 5} daha...
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Size Chart Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80">
          <div className="bg-zinc-900 rounded-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
            <div className="flex items-center justify-between p-6 border-b border-zinc-800">
              <h3 className="text-xl font-medium text-white">
                {editingChart ? 'Beden Tablosunu Düzenle' : 'Yeni Beden Tablosu'}
              </h3>
              <button onClick={closeModal} className="p-2 hover:bg-zinc-800 rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <div>
                <label className="block text-sm font-medium text-zinc-400 mb-2">Kategori</label>
                <select
                  value={selectedCategoryId}
                  onChange={(e) => setSelectedCategoryId(e.target.value)}
                  className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                >
                  <option value="">Kategori Seçin</option>
                  {editingChart ? (
                    categories.filter(cat => 
                      cat.id === editingChart.categoryId || !sizeCharts.some(sc => sc.categoryId === cat.id)
                    ).map(cat => (
                      <option key={cat.id} value={cat.id}>{cat.name}</option>
                    ))
                  ) : (
                    categoriesWithoutChart.map(cat => (
                      <option key={cat.id} value={cat.id}>{cat.name}</option>
                    ))
                  )}
                </select>
                {editingChart && selectedCategoryId !== editingChart.categoryId && (
                  <p className="text-xs text-amber-400 mt-2">
                    Bu beden tablosu seçilen kategoriye taşınacaktır.
                  </p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-3">
                  <label className="text-sm font-medium text-zinc-400">Sütunlar (Ölçü Başlıkları)</label>
                  <button
                    onClick={addColumn}
                    className="text-sm px-3 py-1 bg-zinc-800 hover:bg-zinc-700 rounded-lg flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" /> Sütun Ekle
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {columns.map((col, i) => (
                    <div key={i} className="flex items-center gap-1 bg-zinc-800 rounded-lg overflow-hidden">
                      <input
                        type="text"
                        value={col}
                        onChange={(e) => updateColumn(i, e.target.value)}
                        className="px-3 py-2 bg-transparent text-white text-sm focus:outline-none w-32"
                      />
                      {columns.length > 2 && (
                        <button
                          onClick={() => removeColumn(i)}
                          className="p-2 hover:bg-red-900/50 text-zinc-400 hover:text-red-400"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-3">
                  <label className="text-sm font-medium text-zinc-400">Beden Satırları</label>
                  <button
                    onClick={addRow}
                    className="text-sm px-3 py-1 bg-zinc-800 hover:bg-zinc-700 rounded-lg flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" /> Satır Ekle
                  </button>
                </div>
                
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-zinc-700">
                        {columns.map((col, i) => (
                          <th key={i} className="text-left py-2 px-2 font-medium text-zinc-400 whitespace-nowrap">
                            {col}
                          </th>
                        ))}
                        <th className="w-10"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row, ri) => (
                        <tr key={ri} className="border-b border-zinc-800">
                          {row.map((cell, ci) => (
                            <td key={ci} className="py-1 px-1">
                              <input
                                type="text"
                                value={cell}
                                onChange={(e) => updateCell(ri, ci, e.target.value)}
                                placeholder={ci === 0 ? 'Beden' : 'Ölçü'}
                                className="w-full px-2 py-2 bg-zinc-800 border border-zinc-700 rounded text-white text-sm focus:outline-none focus:ring-1 focus:ring-amber-500/50"
                              />
                            </td>
                          ))}
                          <td className="py-1 px-1">
                            <button
                              onClick={() => removeRow(ri)}
                              className="p-2 hover:bg-red-900/50 text-zinc-400 hover:text-red-400 rounded"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 p-6 border-t border-zinc-800">
              <button
                onClick={closeModal}
                className="px-6 py-2.5 bg-zinc-800 hover:bg-zinc-700 rounded-lg font-medium"
              >
                İptal
              </button>
              <button
                onClick={handleSave}
                disabled={isSaving || !selectedCategoryId}
                className="px-6 py-2.5 bg-white text-black rounded-lg font-medium disabled:opacity-50 flex items-center gap-2"
              >
                {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                {editingChart ? 'Güncelle' : 'Oluştur'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface MenuManagementPanelProps {
  categories: Category[];
}

interface MenuItemData {
  id: string;
  title: string;
  type: 'category' | 'link' | 'submenu';
  categoryId: string | null;
  url: string | null;
  parentId: string | null;
  displayOrder: number;
  isActive: boolean;
  openInNewTab: boolean;
  category?: {
    id: string;
    name: string;
    slug: string;
  } | null;
}

function MenuManagementPanel({ categories }: MenuManagementPanelProps) {
  const queryClient = useQueryClient();
  const [showModal, setShowModal] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItemData | null>(null);
  const [formData, setFormData] = useState({
    title: '',
    type: 'category' as 'category' | 'link' | 'submenu',
    categoryId: '',
    url: '',
    parentId: '',
    isActive: true,
    openInNewTab: false,
  });

  const { data: menuItems = [], isLoading } = useQuery<MenuItemData[]>({
    queryKey: ['admin', 'menu-items'],
    queryFn: async () => {
      const res = await fetch('/api/admin/menu-items', { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch menu items');
      return res.json();
    },
  });

  const createMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      const res = await fetch('/api/admin/menu-items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          ...data,
          categoryId: data.categoryId || null,
          url: data.url || null,
          parentId: data.parentId || null,
          displayOrder: menuItems.length,
        }),
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || 'Failed to create menu item');
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'menu-items'] });
      closeModal();
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: typeof formData }) => {
      const res = await fetch(`/api/admin/menu-items/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          ...data,
          categoryId: data.categoryId || null,
          url: data.url || null,
          parentId: data.parentId || null,
        }),
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || 'Failed to update menu item');
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'menu-items'] });
      closeModal();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/admin/menu-items/${id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Failed to delete menu item');
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'menu-items'] });
    },
  });

  const reorderMutation = useMutation({
    mutationFn: async (items: { id: string; displayOrder: number }[]) => {
      const res = await fetch('/api/admin/menu-items/reorder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ items }),
      });
      if (!res.ok) throw new Error('Failed to reorder menu items');
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'menu-items'] });
    },
  });

  const closeModal = () => {
    setShowModal(false);
    setEditingItem(null);
    setFormData({
      title: '',
      type: 'category',
      categoryId: '',
      url: '',
      parentId: '',
      isActive: true,
      openInNewTab: false,
    });
  };

  const openEditModal = (item: MenuItemData) => {
    setEditingItem(item);
    setFormData({
      title: item.title,
      type: item.type,
      categoryId: item.categoryId || '',
      url: item.url || '',
      parentId: item.parentId || '',
      isActive: item.isActive,
      openInNewTab: item.openInNewTab,
    });
    setShowModal(true);
  };

  const handleSubmit = () => {
    if (editingItem) {
      updateMutation.mutate({ id: editingItem.id, data: formData });
    } else {
      createMutation.mutate(formData);
    }
  };

  const moveItem = (index: number, direction: 'up' | 'down') => {
    const rootItems = menuItems.filter(item => !item.parentId);
    const newIndex = direction === 'up' ? index - 1 : index + 1;
    if (newIndex < 0 || newIndex >= rootItems.length) return;

    const reorderedItems = [...rootItems];
    [reorderedItems[index], reorderedItems[newIndex]] = [reorderedItems[newIndex], reorderedItems[index]];

    const updates = reorderedItems.map((item, idx) => ({
      id: item.id,
      displayOrder: idx,
    }));

    reorderMutation.mutate(updates);
  };

  const rootItems = menuItems.filter(item => !item.parentId);
  const submenuParents = menuItems.filter(item => item.type === 'submenu' && !item.parentId);

  const getTypeLabel = (type: string) => {
    switch (type) {
      case 'category': return 'Kategori';
      case 'link': return 'Link';
      case 'submenu': return 'Alt Menü';
      default: return type;
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-8 h-8 animate-spin text-zinc-400" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-white">Menü Yönetimi</h2>
          <p className="text-zinc-400 text-sm mt-1">Sitenin ana navigasyon menüsünü düzenleyin</p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="flex items-center gap-2 px-4 py-2.5 bg-white text-black rounded-lg font-medium hover:bg-zinc-200 transition-colors"
          data-testid="button-add-menu-item"
        >
          <Plus className="w-5 h-5" />
          Yeni Öğe Ekle
        </button>
      </div>

      <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl overflow-hidden">
        {rootItems.length === 0 ? (
          <div className="text-center py-12">
            <Menu className="w-12 h-12 text-zinc-600 mx-auto mb-4" />
            <p className="text-zinc-400">Henüz menü öğesi eklenmemiş</p>
            <p className="text-zinc-500 text-sm mt-1">Yeni öğe ekleyerek menünüzü oluşturmaya başlayın</p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-800">
            {rootItems.map((item, index) => {
              const children = menuItems.filter(child => child.parentId === item.id);
              return (
                <div key={item.id}>
                  <div className="flex items-center gap-4 p-4 hover:bg-zinc-800/50">
                    <div className="flex flex-col gap-1">
                      <button
                        onClick={() => moveItem(index, 'up')}
                        disabled={index === 0 || reorderMutation.isPending}
                        className="p-1 hover:bg-zinc-700 rounded disabled:opacity-30"
                        data-testid={`button-move-up-${item.id}`}
                      >
                        <ChevronUp className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => moveItem(index, 'down')}
                        disabled={index === rootItems.length - 1 || reorderMutation.isPending}
                        className="p-1 hover:bg-zinc-700 rounded disabled:opacity-30"
                        data-testid={`button-move-down-${item.id}`}
                      >
                        <ChevronDown className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-white">{item.title}</span>
                        {!item.isActive && (
                          <span className="px-2 py-0.5 bg-zinc-700 text-zinc-400 text-xs rounded">Pasif</span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-1 text-sm text-zinc-500">
                        <span className="px-2 py-0.5 bg-zinc-800 rounded text-xs">{getTypeLabel(item.type)}</span>
                        {item.type === 'category' && item.category && (
                          <span>→ {item.category.name}</span>
                        )}
                        {item.type === 'link' && item.url && (
                          <span className="truncate">→ {item.url}</span>
                        )}
                        {item.type === 'submenu' && (
                          <span>({children.length} alt öğe)</span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => openEditModal(item)}
                        className="p-2 hover:bg-zinc-700 rounded text-zinc-400 hover:text-white"
                        data-testid={`button-edit-menu-${item.id}`}
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => {
                          if (confirm('Bu menü öğesini silmek istediğinize emin misiniz?')) {
                            deleteMutation.mutate(item.id);
                          }
                        }}
                        disabled={deleteMutation.isPending}
                        className="p-2 hover:bg-red-900/50 rounded text-zinc-400 hover:text-red-400"
                        data-testid={`button-delete-menu-${item.id}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {children.length > 0 && (
                    <div className="ml-12 border-l border-zinc-700">
                      {children.map((child) => (
                        <div key={child.id} className="flex items-center gap-4 p-4 pl-6 hover:bg-zinc-800/30">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-zinc-300">{child.title}</span>
                              {!child.isActive && (
                                <span className="px-2 py-0.5 bg-zinc-700 text-zinc-400 text-xs rounded">Pasif</span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 mt-1 text-sm text-zinc-500">
                              <span className="px-2 py-0.5 bg-zinc-800 rounded text-xs">{getTypeLabel(child.type)}</span>
                              {child.type === 'category' && child.category && (
                                <span>→ {child.category.name}</span>
                              )}
                              {child.type === 'link' && child.url && (
                                <span className="truncate">→ {child.url}</span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => openEditModal(child)}
                              className="p-2 hover:bg-zinc-700 rounded text-zinc-400 hover:text-white"
                              data-testid={`button-edit-submenu-${child.id}`}
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => {
                                if (confirm('Bu alt menü öğesini silmek istediğinize emin misiniz?')) {
                                  deleteMutation.mutate(child.id);
                                }
                              }}
                              disabled={deleteMutation.isPending}
                              className="p-2 hover:bg-red-900/50 rounded text-zinc-400 hover:text-red-400"
                              data-testid={`button-delete-submenu-${child.id}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-6 border-b border-zinc-800">
              <h3 className="text-xl font-bold text-white">
                {editingItem ? 'Menü Öğesini Düzenle' : 'Yeni Menü Öğesi'}
              </h3>
              <button
                onClick={closeModal}
                className="p-2 hover:bg-zinc-800 rounded-lg text-zinc-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-zinc-400 mb-2">Başlık</label>
                <input
                  type="text"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-lg text-white focus:border-white focus:ring-1 focus:ring-white"
                  placeholder="Menüde görünecek başlık"
                  data-testid="input-menu-title"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-zinc-400 mb-2">Tür</label>
                <div className="grid grid-cols-3 gap-2">
                  {(['category', 'link', 'submenu'] as const).map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setFormData({ ...formData, type, categoryId: '', url: '' })}
                      className={`px-4 py-3 rounded-lg font-medium transition-colors ${
                        formData.type === type
                          ? 'bg-white text-black'
                          : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700'
                      }`}
                      data-testid={`button-type-${type}`}
                    >
                      {getTypeLabel(type)}
                    </button>
                  ))}
                </div>
              </div>

              {formData.type === 'category' && (
                <div>
                  <label className="block text-sm font-medium text-zinc-400 mb-2">Kategori</label>
                  <select
                    value={formData.categoryId}
                    onChange={(e) => setFormData({ ...formData, categoryId: e.target.value })}
                    className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-lg text-white focus:border-white focus:ring-1 focus:ring-white"
                    data-testid="select-menu-category"
                  >
                    <option value="">Kategori seçin</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>{cat.name}</option>
                    ))}
                  </select>
                </div>
              )}

              {formData.type === 'link' && (
                <div>
                  <label className="block text-sm font-medium text-zinc-400 mb-2">URL</label>
                  <input
                    type="text"
                    value={formData.url}
                    onChange={(e) => setFormData({ ...formData, url: e.target.value })}
                    className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-lg text-white focus:border-white focus:ring-1 focus:ring-white"
                    placeholder="https://example.com veya /sayfa"
                    data-testid="input-menu-url"
                  />
                </div>
              )}

              {formData.type === 'submenu' && (
                <div className="p-4 bg-blue-500/10 border border-blue-500/30 rounded-lg">
                  <p className="text-sm text-blue-400">
                    Alt Menü türü bir dropdown oluşturur. Bu öğeyi oluşturduktan sonra, diğer öğeleri bu alt menünün altına ekleyebilirsiniz.
                  </p>
                </div>
              )}

              {formData.type !== 'submenu' && submenuParents.length > 0 && (
                <div>
                  <label className="block text-sm font-medium text-zinc-400 mb-2">Üst Menü (Opsiyonel)</label>
                  <select
                    value={formData.parentId}
                    onChange={(e) => setFormData({ ...formData, parentId: e.target.value })}
                    className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-lg text-white focus:border-white focus:ring-1 focus:ring-white"
                    data-testid="select-parent-menu"
                  >
                    <option value="">Ana menüde göster</option>
                    {submenuParents.filter(p => p.id !== editingItem?.id).map((parent) => (
                      <option key={parent.id} value={parent.id}>{parent.title}</option>
                    ))}
                  </select>
                  <p className="text-xs text-zinc-500 mt-1">Bir alt menünün altında göstermek için seçin</p>
                </div>
              )}

              {formData.type !== 'submenu' && submenuParents.length === 0 && (
                <div className="p-4 bg-zinc-800/50 border border-zinc-700 rounded-lg">
                  <p className="text-sm text-zinc-400">
                    Alt menü öğesi eklemek için önce "Alt Menü" türünde bir öğe oluşturun.
                  </p>
                </div>
              )}

              <div className="flex items-center gap-6 pt-2">
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.isActive}
                    onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                    className="w-5 h-5 bg-zinc-700 border-zinc-600 rounded text-white focus:ring-white"
                    data-testid="checkbox-menu-active"
                  />
                  <span className="text-zinc-300">Aktif</span>
                </label>

                {formData.type === 'link' && (
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.openInNewTab}
                      onChange={(e) => setFormData({ ...formData, openInNewTab: e.target.checked })}
                      className="w-5 h-5 bg-zinc-700 border-zinc-600 rounded text-white focus:ring-white"
                      data-testid="checkbox-new-tab"
                    />
                    <span className="text-zinc-300">Yeni sekmede aç</span>
                  </label>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 p-6 border-t border-zinc-800">
              <button
                onClick={closeModal}
                className="px-6 py-2.5 bg-zinc-800 hover:bg-zinc-700 rounded-lg font-medium"
              >
                İptal
              </button>
              <button
                onClick={handleSubmit}
                disabled={
                  createMutation.isPending || 
                  updateMutation.isPending || 
                  !formData.title ||
                  (formData.type === 'category' && !formData.categoryId) ||
                  (formData.type === 'link' && !formData.url)
                }
                className="px-6 py-2.5 bg-white text-black rounded-lg font-medium disabled:opacity-50 flex items-center gap-2"
                data-testid="button-save-menu-item"
              >
                {(createMutation.isPending || updateMutation.isPending) && (
                  <Loader2 className="w-4 h-4 animate-spin" />
                )}
                {editingItem ? 'Güncelle' : 'Ekle'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
