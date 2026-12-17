import { useEffect, useState } from 'react';
import { Check, Upload } from 'lucide-react';
import {
  extractStateCodeFromGstin,
  findStateByCode,
  INDIAN_STATES,
} from '../data/indianStates';
import type { CompanyProfile } from '../types/billing';
import { useConfirm } from './ConfirmDialog';

interface CompanyProfileViewProps {
  company: CompanyProfile;
  onSave: (next: CompanyProfile) => Promise<void> | void;
}

const MAX_INLINE_IMAGE_BYTES = 400 * 1024;

export function CompanyProfileView({ company, onSave }: CompanyProfileViewProps) {
  const confirm = useConfirm();
  const [form, setForm] = useState<CompanyProfile>(company);
  const [savedFlag, setSavedFlag] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setForm(company);
  }, [company]);

  const handleGstinChange = (val: string) => {
    const upper = val.toUpperCase();
    const detectedCode = extractStateCodeFromGstin(upper);
    const st = detectedCode ? findStateByCode(detectedCode) : undefined;
    const pan = upper.length >= 12 ? upper.slice(2, 12) : form.pan;
    setForm({
      ...form,
      gstin: upper,
      pan,
      ...(st ? { state: st.name, stateCode: st.code } : {}),
    });
  };

  const handleImageUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'logoDataUrl' | 'signatureDataUrl'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_INLINE_IMAGE_BYTES) {
      setErrorMsg(
        'Selected image exceeds 400 KB limit for Firestore profile storage. Please use a smaller PNG/JPEG.'
      );
      e.target.value = '';
      return;
    }
    setErrorMsg('');
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((prev) => ({ ...prev, [field]: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveImage = async (
    field: 'logoDataUrl' | 'signatureDataUrl',
    label: string
  ) => {
    const ok = await confirm({
      title: `Remove ${label}?`,
      description: `Remove the uploaded ${label.toLowerCase()} from the company profile? Click Save Company Profile afterwards to update Cloud Firestore.`,
      confirmLabel: 'Remove',
      variant: 'danger',
    });
    if (!ok) return;
    setForm((prev) => ({ ...prev, [field]: '' }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await confirm({
      title: 'Save Company Profile Changes?',
      description: `Update "${
        form.name || 'Company Profile'
      }" in Cloud Firestore? This updates the seller header and footer across your invoices.`,
      confirmLabel: 'Save Changes',
      variant: 'primary',
    });
    if (!ok) return;

    setErrorMsg('');
    setSaving(true);
    try {
      await onSave(form);
      setSavedFlag(true);
      setTimeout(() => setSavedFlag(false), 2500);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Could not save company profile to Firebase.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1000px] px-6 py-6">
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">
              Company, Bank &amp; Signatory Profile
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Details shown on the seller header and footer of every TallyPrime A4 bill
            </p>
          </div>
          <div className="flex items-center gap-3">
            {savedFlag && (
              <span className="inline-flex items-center gap-1 text-sm font-medium text-emerald-700">
                <Check className="h-4 w-4" aria-hidden="true" />
                Saved to Firebase
              </span>
            )}
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Company Profile'}
            </button>
          </div>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700"
          >
            {errorMsg}
          </div>
        )}

        {/* Seller Identity */}
        <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
          <h2 className="font-display text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2">
            Seller Company Details
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="comp-name" className="block text-xs font-medium text-slate-700 mb-1">
                Registered Company Name
              </label>
              <input
                id="comp-name"
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="comp-gstin" className="block text-xs font-medium text-slate-700 mb-1">
                GSTIN / UIN
              </label>
              <input
                id="comp-gstin"
                type="text"
                maxLength={15}
                value={form.gstin}
                onChange={(e) => handleGstinChange(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm font-mono uppercase"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="comp-state" className="block text-xs font-medium text-slate-700 mb-1">
                State &amp; Code
              </label>
              <select
                id="comp-state"
                value={form.stateCode}
                onChange={(e) => {
                  const st = findStateByCode(e.target.value);
                  if (st) setForm({ ...form, state: st.name, stateCode: st.code });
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
              <label htmlFor="comp-pan" className="block text-xs font-medium text-slate-700 mb-1">
                Company PAN
              </label>
              <input
                id="comp-pan"
                type="text"
                value={form.pan}
                onChange={(e) => setForm({ ...form, pan: e.target.value.toUpperCase() })}
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm font-mono uppercase"
              />
            </div>
            <div>
              <label htmlFor="comp-cin" className="block text-xs font-medium text-slate-700 mb-1">
                CIN (Optional)
              </label>
              <input
                id="comp-cin"
                type="text"
                value={form.cin}
                onChange={(e) => setForm({ ...form, cin: e.target.value.toUpperCase() })}
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm font-mono uppercase"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="comp-phone" className="block text-xs font-medium text-slate-700 mb-1">
                Phone
              </label>
              <input
                id="comp-phone"
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="comp-email" className="block text-xs font-medium text-slate-700 mb-1">
                E-Mail
              </label>
              <input
                id="comp-email"
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="comp-addr" className="block text-xs font-medium text-slate-700 mb-1">
              Registered Address
            </label>
            <textarea
              id="comp-addr"
              rows={3}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
        </section>

        {/* Bank Details */}
        <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
          <h2 className="font-display text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2">
            Company&apos;s Bank &amp; UPI Details
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="bank-name" className="block text-xs font-medium text-slate-700 mb-1">
                Bank Name
              </label>
              <input
                id="bank-name"
                type="text"
                value={form.bankName}
                onChange={(e) => setForm({ ...form, bankName: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="bank-ac" className="block text-xs font-medium text-slate-700 mb-1">
                Account No.
              </label>
              <input
                id="bank-ac"
                type="text"
                value={form.accountNo}
                onChange={(e) => setForm({ ...form, accountNo: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm font-mono-num"
              />
            </div>
            <div>
              <label htmlFor="bank-branch" className="block text-xs font-medium text-slate-700 mb-1">
                Branch
              </label>
              <input
                id="bank-branch"
                type="text"
                value={form.branch}
                onChange={(e) => setForm({ ...form, branch: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="bank-ifsc" className="block text-xs font-medium text-slate-700 mb-1">
                IFS Code
              </label>
              <input
                id="bank-ifsc"
                type="text"
                value={form.ifsc}
                onChange={(e) => setForm({ ...form, ifsc: e.target.value.toUpperCase() })}
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm font-mono uppercase"
              />
            </div>
            <div>
              <label htmlFor="bank-upi" className="block text-xs font-medium text-slate-700 mb-1">
                UPI ID (Optional)
              </label>
              <input
                id="bank-upi"
                type="text"
                value={form.upiId}
                onChange={(e) => setForm({ ...form, upiId: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
          </div>
        </section>

        {/* Declaration, Jurisdiction, Logo & Signature */}
        <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
          <h2 className="font-display text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2">
            Declaration, Jurisdiction &amp; Images
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="comp-jur" className="block text-xs font-medium text-slate-700 mb-1">
                Jurisdiction City
              </label>
              <input
                id="comp-jur"
                type="text"
                value={form.jurisdiction}
                onChange={(e) => setForm({ ...form, jurisdiction: e.target.value })}
                placeholder="MUMBAI"
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="comp-siglbl" className="block text-xs font-medium text-slate-700 mb-1">
                Signatory Label
              </label>
              <input
                id="comp-siglbl"
                type="text"
                value={form.signatoryLabel}
                onChange={(e) => setForm({ ...form, signatoryLabel: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
          </div>
          <div>
            <label htmlFor="comp-decl" className="block text-xs font-medium text-slate-700 mb-1">
              Invoice Declaration Text
            </label>
            <textarea
              id="comp-decl"
              rows={2}
              value={form.declaration}
              onChange={(e) => setForm({ ...form, declaration: e.target.value })}
              className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="rounded-md border border-slate-200 p-3">
              <div className="text-xs font-medium text-slate-700 mb-2">Company Logo (Optional)</div>
              <div className="flex items-center gap-3">
                {form.logoDataUrl && (
                  <img
                    src={form.logoDataUrl}
                    alt="Company logo preview"
                    referrerPolicy="no-referrer"
                    className="h-12 w-12 rounded border border-slate-200 object-contain"
                  />
                )}
                <label className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Upload Logo</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg"
                    onChange={(e) => handleImageUpload(e, 'logoDataUrl')}
                    className="hidden"
                  />
                </label>
                {form.logoDataUrl && (
                  <button
                    type="button"
                    onClick={() => void handleRemoveImage('logoDataUrl', 'Company Logo')}
                    className="text-xs text-red-600 hover:underline cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>

            <div className="rounded-md border border-slate-200 p-3">
              <div className="text-xs font-medium text-slate-700 mb-2">
                Digital Signature / Stamp (Optional)
              </div>
              <div className="flex items-center gap-3">
                {form.signatureDataUrl && (
                  <img
                    src={form.signatureDataUrl}
                    alt="Signature preview"
                    referrerPolicy="no-referrer"
                    className="h-12 max-w-[120px] rounded border border-slate-200 object-contain"
                  />
                )}
                <label className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Upload Signature</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg"
                    onChange={(e) => handleImageUpload(e, 'signatureDataUrl')}
                    className="hidden"
                  />
                </label>
                {form.signatureDataUrl && (
                  <button
                    type="button"
                    onClick={() => void handleRemoveImage('signatureDataUrl', 'Digital Signature')}
                    className="text-xs text-red-600 hover:underline cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>
      </form>
    </div>
  );
}
