'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import {
  Box,
  ChevronDown,
  CircleDollarSign,
  ClipboardList,
  LayoutDashboard,
  Menu,
  PackageSearch,
  Search,
  Settings2,
  ShieldCheck,
  ShoppingBag,
  TrendingUp,
  UserRound,
  Users,
  X,
} from 'lucide-react';

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';

type Summary = {
  revenue: number;
  orders: number;
  customers: number;
  products: number;
  lowStock: number;
  recentOrders: { id: number; name: string; email: string; status: string; total: number; created_at: string }[];
  bestSellers: { name: string; units: number }[];
};

type Customer = { id: number; name: string; email: string; role: string; created_at: string };

type View = 'overview' | 'catalog' | 'orders' | 'customers' | 'access';

const emptySummary: Summary = { revenue: 0, orders: 0, customers: 0, products: 0, lowStock: 0, recentOrders: [], bestSellers: [] };

const navItems: { id: View; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'catalog', label: 'Catalog', icon: Box },
  { id: 'orders', label: 'Orders', icon: ClipboardList },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'access', label: 'Access & roles', icon: ShieldCheck },
];

export default function DashboardPage() {
  const [adminKey, setAdminKey] = useState('');
  const [savedKey, setSavedKey] = useState('');
  const [summary, setSummary] = useState<Summary>(emptySummary);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [view, setView] = useState<View>('overview');
  const [query, setQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);

  const loadDashboard = async (key: string) => {
    if (!key) return;
    setIsLoading(true);
    setError('');
    try {
      const headers = { 'x-admin-key': key };
      const [summaryResponse, usersResponse] = await Promise.all([
        fetch(`${apiBaseUrl}/admin/summary`, { headers }),
        fetch(`${apiBaseUrl}/admin/users`, { headers }),
      ]);
      if (!summaryResponse.ok || !usersResponse.ok) throw new Error('Admin access was denied or the API is offline.');
      setSummary(await summaryResponse.json());
      setCustomers(await usersResponse.json());
      setSavedKey(key);
      localStorage.setItem('shein_admin_key', key);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load dashboard');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    const key = localStorage.getItem('shein_admin_key');
    if (!key) return;
    const restoreTimer = window.setTimeout(() => void loadDashboard(key), 0);
    return () => window.clearTimeout(restoreTimer);
  }, []);

  const filteredCustomers = useMemo(
    () => customers.filter((customer) => `${customer.name} ${customer.email}`.toLowerCase().includes(query.toLowerCase())),
    [customers, query],
  );

  const updateRole = async (id: number, role: string) => {
    const response = await fetch(`${apiBaseUrl}/admin/users/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-admin-key': savedKey },
      body: JSON.stringify({ role }),
    });
    if (!response.ok) {
      setError('Could not update this user role.');
      return;
    }
    setCustomers((current) => current.map((customer) => customer.id === id ? { ...customer, role } : customer));
  };

  const selectView = (nextView: View) => {
    setView(nextView);
    setMobileOpen(false);
  };

  if (!savedKey) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#edf1f1] px-5 py-12">
        <section className="w-full max-w-117.5 bg-[#172b35] p-8 text-white shadow-[0_24px_60px_rgba(23,43,53,0.2)] sm:p-11">
          <div className="mb-9 flex items-center justify-between"><p className="text-xl font-black tracking-[0.2em]">SHEIN</p><ShieldCheck className="h-5 w-5 text-[#a8c6c3]" /></div>
          <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#a8c6c3]">Operations console</p>
          <h1 className="mt-3 text-4xl font-black tracking-tighter">Run the store.</h1>
          <p className="mt-4 max-w-sm text-sm leading-6 text-white/65">Manage products, orders, customer access, and daily performance from one quiet workspace.</p>
          <form className="mt-9 space-y-4" onSubmit={(event) => { event.preventDefault(); void loadDashboard(adminKey); }}>
            <label className="block text-xs font-bold uppercase tracking-widest text-white/80">Admin access key<input type="password" value={adminKey} onChange={(event) => setAdminKey(event.target.value)} placeholder="Enter ADMIN_KEY" className="mt-2 h-12 w-full border border-white/20 bg-white/10 px-3 text-sm text-white outline-none placeholder:text-white/30 focus:border-[#a8c6c3]" /></label>
            {error && <p className="text-sm text-[#ffb4a8]" role="alert">{error}</p>}
            <button type="submit" disabled={isLoading} className="h-12 w-full bg-[#dcebe5] text-sm font-bold uppercase tracking-widest text-[#172b35] transition-colors hover:bg-white">{isLoading ? 'Connecting...' : 'Open dashboard'}</button>
          </form>
          <Link href="/" className="mt-7 block text-center text-xs text-white/55 underline underline-offset-4">Return to storefront</Link>
        </section>
      </main>
    );
  }

  const metricCards = [
    { label: 'Gross revenue', value: `₹${summary.revenue.toLocaleString('en-IN')}`, detail: 'All non-cancelled orders', icon: CircleDollarSign, tint: 'bg-[#e4f1eb] text-[#2e6b58]' },
    { label: 'Orders', value: summary.orders.toString(), detail: 'Across every channel', icon: ShoppingBag, tint: 'bg-[#e6edf4] text-[#31536a]' },
    { label: 'Customers', value: summary.customers.toString(), detail: 'Registered accounts', icon: UserRound, tint: 'bg-[#f3e9dc] text-[#956b3d]' },
    { label: 'Low stock', value: summary.lowStock.toString(), detail: 'Needs replenishment', icon: PackageSearch, tint: 'bg-[#f5e0e2] text-[#a3484b]' },
  ];

  return (
    <div className="min-h-screen bg-[#f4f6f5] text-[#1b2a31]">
      <div className="flex min-h-screen">
        <aside className={`${mobileOpen ? 'translate-x-0' : '-translate-x-full'} fixed inset-y-0 left-0 z-40 w-65 bg-[#172b35] p-6 text-white transition-transform lg:static lg:translate-x-0`}>
          <div className="flex items-center justify-between"><p className="text-xl font-black tracking-[0.2em]">SHEIN</p><button className="lg:hidden" onClick={() => setMobileOpen(false)} aria-label="Close navigation"><X className="h-5 w-5" /></button></div>
          <p className="mt-2 text-[10px] uppercase tracking-[0.2em] text-white/45">Admin workspace</p>
          <nav className="mt-12 space-y-1">{navItems.map(({ id, label, icon: Icon }) => <button key={id} onClick={() => selectView(id)} className={`flex w-full items-center gap-3 px-3 py-3 text-left text-sm transition-colors ${view === id ? 'bg-[#dcebe5] font-bold text-[#172b35]' : 'text-white/65 hover:bg-white/10 hover:text-white'}`}><Icon className="h-4 w-4" />{label}</button>)}</nav>
          <div className="mt-auto hidden border-t border-white/10 pt-5 lg:block"><Link href="/" className="flex items-center gap-3 px-3 py-3 text-sm text-white/60 hover:text-white"><ShoppingBag className="h-4 w-4" />View storefront</Link><button onClick={() => { localStorage.removeItem('shein_admin_key'); setSavedKey(''); }} className="mt-2 flex w-full items-center gap-3 px-3 py-3 text-left text-sm text-white/60 hover:text-white"><Settings2 className="h-4 w-4" />Sign out</button></div>
        </aside>

        <div className="min-w-0 flex-1">
          <header className="flex h-20 items-center justify-between border-b border-[#dfe5e2] bg-white px-5 sm:px-8"><div className="flex items-center gap-3"><button className="lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Menu className="h-5 w-5" /></button><div><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#6f8888]">Tuesday, September 15</p><h1 className="mt-1 text-xl font-black tracking-[-0.03em] sm:text-2xl">{view === 'overview' ? 'Good morning, team.' : navItems.find((item) => item.id === view)?.label}</h1></div></div><button onClick={() => void loadDashboard(savedKey)} className="hidden items-center gap-2 border border-[#dfe5e2] px-3 py-2 text-xs font-bold uppercase tracking-[0.08em] sm:flex"><TrendingUp className="h-4 w-4 text-[#31536a]" />Refresh data</button></header>
          <main className="mx-auto max-w-362.5 space-y-7 p-5 sm:p-8">
            {error && <div className="border border-[#e6b7b7] bg-[#fff3f3] px-4 py-3 text-sm text-[#9b3f3f]">{error}</div>}
            {view === 'overview' && <><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{metricCards.map(({ label, value, detail, icon: Icon, tint }) => <div key={label} className="bg-white p-5 shadow-[0_4px_18px_rgba(23,43,53,0.04)]"><div className="flex items-start justify-between"><div><p className="text-xs font-bold uppercase tracking-widest text-[#81908e]">{label}</p><p className="mt-4 text-3xl font-black tracking-tighter">{value}</p><p className="mt-2 text-xs text-[#87928f]">{detail}</p></div><div className={`p-3 ${tint}`}><Icon className="h-5 w-5" /></div></div></div>)}</div><div className="grid gap-6 xl:grid-cols-[1.45fr_1fr]"><section className="bg-white p-5 sm:p-7"><div className="flex items-center justify-between"><div><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#6f8888]">Live pulse</p><h2 className="mt-1 text-xl font-black">Recent orders</h2></div><button onClick={() => setView('orders')} className="text-xs font-bold uppercase tracking-widest underline underline-offset-4">View all</button></div><div className="mt-6 overflow-x-auto"><table className="w-full min-w-130 text-left text-sm"><thead className="border-b border-[#e5e9e7] text-[10px] uppercase tracking-widest text-[#899692]"><tr><th className="pb-3">Order</th><th className="pb-3">Customer</th><th className="pb-3">Status</th><th className="pb-3 text-right">Value</th></tr></thead><tbody>{summary.recentOrders.map((order) => <tr key={order.id} className="border-b border-[#edf0ee] last:border-0"><td className="py-4 font-bold">#{order.id.toString().padStart(5, '0')}</td><td className="py-4"><p className="font-semibold">{order.name}</p><p className="text-xs text-[#899692]">{order.email}</p></td><td className="py-4"><span className="bg-[#e4f1eb] px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-[#2e6b58]">{order.status}</span></td><td className="py-4 text-right font-bold">₹{order.total.toLocaleString('en-IN')}</td></tr>)}</tbody></table>{summary.recentOrders.length === 0 && <p className="py-10 text-center text-sm text-[#899692]">Orders will appear here once customers check out.</p>}</div></section><section className="bg-[#172b35] p-5 text-white sm:p-7"><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#a8c6c3]">Merchandising</p><h2 className="mt-1 text-xl font-black">Best sellers</h2><div className="mt-7 space-y-5">{summary.bestSellers.map((product, index) => <div key={product.name} className="flex items-center gap-3"><span className="flex h-8 w-8 items-center justify-center bg-white/10 text-xs font-bold">0{index + 1}</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{product.name}</p><div className="mt-2 h-1 bg-white/10"><div className="h-1 bg-[#a8c6c3]" style={{ width: `${Math.min(100, product.units * 8)}%` }} /></div></div><span className="text-xs text-white/50">{product.units} sold</span></div>)}{summary.bestSellers.length === 0 && <p className="text-sm text-white/55">Sales insights will build as orders arrive.</p>}</div></section></div></>}
            {view === 'catalog' && <Workspace title="Catalog" eyebrow="Product operations" description="Keep the collection fresh, discoverable, and ready to sell." cards={['Active products', summary.products.toString(), 'Low stock alerts', summary.lowStock.toString(), 'Categories', '3', 'Draft campaigns', '4']}><div className="grid gap-4 sm:grid-cols-3"><ActionCard icon={Box} title="Add product" detail="Create a new product listing" /><ActionCard icon={TrendingUp} title="Merchandise" detail="Review what is moving" /><ActionCard icon={PackageSearch} title="Replenishment" detail="Prioritize low stock" /></div></Workspace>}
            {view === 'orders' && <Workspace title="Orders" eyebrow="Fulfillment center" description="Track every purchase from payment to doorstep." cards={['Open orders', summary.orders.toString(), 'Revenue', `₹${summary.revenue.toLocaleString('en-IN')}`, 'Returns', '0', 'Avg. order', summary.orders ? `₹${Math.round(summary.revenue / summary.orders).toLocaleString('en-IN')}` : '₹0']}><div className="bg-white p-5 sm:p-7"><TableOrders orders={summary.recentOrders} /></div></Workspace>}
            {view === 'customers' && <Workspace title="Customers" eyebrow="Relationship view" description="Understand your audience and keep every interaction personal." cards={['Total customers', summary.customers.toString(), 'New this month', customers.filter((customer) => new Date(customer.created_at).getMonth() === new Date().getMonth()).length.toString(), 'Support cases', '0', 'VIP customers', '0']}><CustomerTable customers={filteredCustomers} query={query} setQuery={setQuery} /></Workspace>}
            {view === 'access' && <Workspace title="Access & roles" eyebrow="Permission center" description="Give teammates exactly the access their work requires." cards={['People with access', customers.length.toString(), 'Admins', customers.filter((customer) => customer.role === 'admin').length.toString(), 'Editors', customers.filter((customer) => customer.role === 'editor').length.toString(), 'Support', customers.filter((customer) => customer.role === 'support').length.toString()]}><CustomerTable customers={filteredCustomers} query={query} setQuery={setQuery} canEditRole onRoleChange={updateRole} /></Workspace>}
          </main>
        </div>
      </div>
    </div>
  );
}

function Workspace({ title, eyebrow, description, cards, children }: { title: string; eyebrow: string; description: string; cards: string[]; children: React.ReactNode }) {
  return <><div><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#6f8888]">{eyebrow}</p><p className="mt-2 max-w-xl text-sm text-[#72817f]">{description}</p></div><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: cards.length / 2 }, (_, index) => <div key={cards[index * 2]} className="bg-white p-5"><p className="text-xs font-bold uppercase tracking-widest text-[#81908e]">{cards[index * 2]}</p><p className="mt-3 text-2xl font-black">{cards[index * 2 + 1]}</p></div>)}</div><h2 className="text-xl font-black">{title}</h2>{children}</>;
}

function ActionCard({ icon: Icon, title, detail }: { icon: typeof Box; title: string; detail: string }) {
  return <button className="flex items-start gap-4 bg-white p-5 text-left transition-shadow hover:shadow-[0_8px_24px_rgba(23,43,53,0.08)]"><span className="bg-[#e6edf4] p-3 text-[#31536a]"><Icon className="h-5 w-5" /></span><span><span className="block font-bold">{title}</span><span className="mt-1 block text-xs text-[#81908e]">{detail}</span></span></button>;
}

function TableOrders({ orders }: { orders: Summary['recentOrders'] }) {
  return <div className="overflow-x-auto"><table className="w-full min-w-150 text-left text-sm"><thead className="border-b border-[#e5e9e7] text-[10px] uppercase tracking-widest text-[#899692]"><tr><th className="pb-3">Order</th><th className="pb-3">Customer</th><th className="pb-3">Status</th><th className="pb-3 text-right">Total</th></tr></thead><tbody>{orders.map((order) => <tr key={order.id} className="border-b border-[#edf0ee]"><td className="py-4 font-bold">#{order.id}</td><td className="py-4">{order.name}<span className="block text-xs text-[#899692]">{order.email}</span></td><td className="py-4 uppercase text-xs font-bold text-[#2e6b58]">{order.status}</td><td className="py-4 text-right font-bold">₹{order.total.toLocaleString('en-IN')}</td></tr>)}</tbody></table></div>;
}

function CustomerTable({ customers, query, setQuery, canEditRole = false, onRoleChange }: { customers: Customer[]; query: string; setQuery: (value: string) => void; canEditRole?: boolean; onRoleChange?: (id: number, role: string) => void }) {
  return <div className="bg-white p-5 sm:p-7"><div className="relative max-w-sm"><Search className="absolute left-3 top-3 h-4 w-4 text-[#899692]" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search people" className="h-10 w-full border border-[#dfe5e2] pl-9 pr-3 text-sm outline-none focus:border-[#31536a]" /></div><div className="mt-5 overflow-x-auto"><table className="w-full min-w-155 text-left text-sm"><thead className="border-b border-[#e5e9e7] text-[10px] uppercase tracking-widest text-[#899692]"><tr><th className="pb-3">Person</th><th className="pb-3">Joined</th><th className="pb-3">Role</th><th className="pb-3 text-right">Access</th></tr></thead><tbody>{customers.map((customer) => <tr key={customer.id} className="border-b border-[#edf0ee]"><td className="py-4"><p className="font-bold">{customer.name}</p><p className="text-xs text-[#899692]">{customer.email}</p></td><td className="py-4 text-xs text-[#72817f]">{new Date(customer.created_at).toLocaleDateString('en-IN')}</td><td className="py-4"><span className="bg-[#edf1f1] px-2 py-1 text-[10px] font-bold uppercase tracking-wide">{customer.role}</span></td><td className="py-4 text-right">{canEditRole ? <label className="relative inline-flex items-center"><select value={customer.role} onChange={(event) => onRoleChange?.(customer.id, event.target.value)} className="appearance-none border border-[#dfe5e2] bg-white py-2 pl-3 pr-8 text-xs font-semibold"><option value="customer">Customer</option><option value="support">Support</option><option value="editor">Editor</option><option value="admin">Admin</option></select><ChevronDown className="pointer-events-none absolute right-2 h-3 w-3" /></label> : <span className="text-xs text-[#899692]">Active</span>}</td></tr>)}</tbody></table>{customers.length === 0 && <p className="py-10 text-center text-sm text-[#899692]">No people match this search.</p>}</div></div>;
}
