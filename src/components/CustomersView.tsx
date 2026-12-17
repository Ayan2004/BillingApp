import { useState } from 'react';
import { FilePlus2, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import {
  extractStateCodeFromGstin,
  findStateByCode,
  INDIAN_STATES,
} from '../data/indianStates';
import type { Customer } from '../types/billing';
import { useConfirm } from './ConfirmDialog';

interface CustomersViewProps {
  customers: Customer[];
  onSaveCustomer: (customer: Customer) => void;
  onDeleteCustomer: (id: string) => void;
  onBillCustomer: (customer: Customer) => void;
}

function emptyCustomerForm(): Customer {
  const now = new Date().toISOString();
  return {
    id: `cust-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: '',
    gstin: '',
    state: 'Maharashtra',
    stateCode: '27',
    address: '',
    phone: '',
    email: '',
    pan: '',
    shippingSameAsBilling: true,
    shippingName: '',
    shippingAddress: '',
    shippingState: 'Maharashtra',
    shippingStateCode: '27',
    notes: '',
    createdAt: now,
    updatedAt: now,
  };
}

export function CustomersView({
  customers,
  onSaveCustomer,
  onDeleteCustomer,
  onBillCustomer,
}: CustomersViewProps) {
  const confirm = useConfirm();
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Customer | null>(null);
  const [formError, setFormError] = useState('');

  const filtered = customers.filter((c) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      c.gstin.toLowerCase().includes(q) ||
      c.state.toLowerCase().includes(q) ||
      c.phone.toLowerCase().includes(q)
    );
  });

  const handleOpenNew = () => {
    setFormError('');
    setEditing(emptyCustomerForm());
  };

  const handleEdit = async (c: Customer) => {
    const ok = await confirm({
      title: `Edit Customer "${c.name}"?`,
      description: `Open "${c.name}" to modify their billing, GSTIN, or shipping details?`,
      confirmLabel: 'Edit Customer',
      variant: 'primary',
    });
    if (!ok) return;
    setFormError('');
    setEditing({ ...c });
  };

  const handleGstinInput = (val: string) => {
    if (!editing) return;
    const upper = val.toUpperCase();
    const detectedCode = extractStateCodeFromGstin(upper);
    const st = detectedCode ? findStateByCode(detectedCode) : undefined;
    const pan = upper.length >= 12 ? upper.slice(2, 12) : editing.pan;
    setEditing({
      ...editing,
      gstin: upper,
      pan,
      ...(st ? { state: st.name, stateCode: st.code } : {}),
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (!editing.name.trim()) {
      setFormError('Party / Customer Name is required.');
      return;
    }
    onSaveCustomer({
      ...editing,
      name: editing.name.trim(),
      updatedAt: new Date().toISOString(),
    });
    setEditing(null);
    setFormError('');
  };

  return (
    <div className="mx-auto max-w-[1200px] px-6 py-6 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Customer Party Ledgers
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {customers.length} saved {customers.length === 1 ? 'party' : 'parties'} · Synced to
            Cloud Firestore
          </p>
        </div>
        <button
          type="button"
          onClick={handleOpenNew}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 cursor-pointer"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Add Customer</span>
        </button>
      </div>

      {/* Add / Edit Form Panel */}
      {editing && (
        <form
          onSubmit={handleSubmit}
          className="rounded-lg border border-blue-200 bg-white p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="font-display text-base font-semibold text-slate-900">
              {customers.some((c) => c.id === editing.id)
                ? `Edit Customer: ${editing.name}`
                : 'New Customer Ledger'}
            </h2>
            <button
              type="button"
              onClick={() => setEditing(null)}
              aria-label="Cancel customer edit"
              className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {formError && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="cust-name" className="block text-xs font-medium text-slate-700 mb-1">
                Party / Company Name *
              </label>
              <input
                id="cust-name"
                type="text"
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                placeholder="e.g. Bharat Precision Engineering Works"
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="cust-gstin" className="block text-xs font-medium text-slate-700 mb-1">
                GSTIN / UIN
              </label>
              <input
                id="cust-gstin"
                type="text"
                maxLength={15}
                value={editing.gstin}
                onChange={(e) => handleGstinInput(e.target.value)}
                placeholder="27AAACB4128M1Z9"
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm font-mono uppercase"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="cust-state" className="block text-xs font-medium text-slate-700 mb-1">
                State &amp; Code
              </label>
              <select
                id="cust-state"
                value={editing.stateCode}
                onChange={(e) => {
                  const st = findStateByCode(e.target.value);
                  if (st) {
                    setEditing({ ...editing, state: st.name, stateCode: st.code });
                  }
                }}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
              >
                {INDIAN_STATES.map((st) => (
                  <option key={st.code} value={st.code}>
                    {st.code} - {st.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="cust-phone" className="block text-xs font-medium text-slate-700 mb-1">
                Phone
              </label>
              <input
                id="cust-phone"
                type="text"
                value={editing.phone}
                onChange={(e) => setEditing({ ...editing, phone: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="cust-email" className="block text-xs font-medium text-slate-700 mb-1">
                Email
              </label>
              <input
                id="cust-email"
                type="email"
                value={editing.email}
                onChange={(e) => setEditing({ ...editing, email: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="cust-addr" className="block text-xs font-medium text-slate-700 mb-1">
              Billing Address
            </label>
            <textarea
              id="cust-addr"
              rows={2}
              value={editing.address}
              onChange={(e) => setEditing({ ...editing, address: e.target.value })}
              className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>

          <div>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={editing.shippingSameAsBilling}
                onChange={(e) =>
                  setEditing({ ...editing, shippingSameAsBilling: e.target.checked })
                }
                className="h-4 w-4 rounded border-slate-300 text-blue-700"
              />
              <span>Shipping (Consignee) address is same as billing address</span>
            </label>

            {!editing.shippingSameAsBilling && (
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-md border border-slate-200 bg-slate-50 p-3">
                <div>
                  <label htmlFor="cust-ship-name" className="block text-xs text-slate-600 mb-1">
                    Shipping Name
                  </label>
                  <input
                    id="cust-ship-name"
                    type="text"
                    value={editing.shippingName}
                    onChange={(e) => setEditing({ ...editing, shippingName: e.target.value })}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="cust-ship-state" className="block text-xs text-slate-600 mb-1">
                    Shipping State
                  </label>
                  <select
                    id="cust-ship-state"
                    value={editing.shippingStateCode || editing.stateCode}
                    onChange={(e) => {
                      const st = findStateByCode(e.target.value);
                      if (st) {
                        setEditing({
                          ...editing,
                          shippingState: st.name,
                          shippingStateCode: st.code,
                        });
                      }
                    }}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  >
                    {INDIAN_STATES.map((st) => (
                      <option key={st.code} value={st.code}>
                        {st.code} - {st.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="cust-ship-addr" className="block text-xs text-slate-600 mb-1">
                    Shipping Address
                  </label>
                  <textarea
                    id="cust-ship-addr"
                    rows={2}
                    value={editing.shippingAddress}
                    onChange={(e) =>
                      setEditing({ ...editing, shippingAddress: e.target.value })
                    }
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 cursor-pointer"
            >
              Save Customer
            </button>
          </div>
        </form>
      )}

      {/* Search Bar */}
      <div className="rounded-lg border border-slate-200 bg-white p-3.5">
        <div className="relative max-w-md">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter customers by name, GSTIN, state, or phone..."
            aria-label="Filter customers"
            className="w-full rounded-md border border-slate-300 pl-9 pr-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
          />
        </div>
      </div>

      {/* Customer Table */}
      {filtered.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-12 text-center">
          <h2 className="font-display text-base font-semibold text-slate-900">
            {customers.length === 0 ? 'No customers saved yet' : 'No customers match your filter'}
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Add your regular B2B buyers to auto-fill GSTIN, state code, and shipping details in one click.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="px-4 py-3">Party Name</th>
                <th className="px-4 py-3">GSTIN / UIN</th>
                <th className="px-4 py-3">State</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((cust) => (
                <tr key={cust.id} className="hover:bg-slate-50 transition-colors">
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{cust.name}</div>
                    <div className="text-xs text-slate-500 line-clamp-1">
                      {cust.address.replace(/\n/g, ', ')}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-700 whitespace-nowrap">
                    {cust.gstin || 'Unregistered'}
                  </td>
                  <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                    {cust.state} ({cust.stateCode})
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    <div>{cust.phone || '—'}</div>
                    <div>{cust.email}</div>
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onBillCustomer(cust)}
                        className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100 cursor-pointer"
                      >
                        <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Bill Party</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleEdit(cust)}
                        aria-label={`Edit ${cust.name}`}
                        className="rounded border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteCustomer(cust.id)}
                        aria-label={`Delete ${cust.name}`}
                        className="rounded border border-slate-200 p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
