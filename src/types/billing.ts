export interface Customer {
  id: string;
  name: string;
  gstin: string;
  state: string;
  stateCode: string;
  address: string;
  phone: string;
  email: string;
  pan: string;
  shippingSameAsBilling: boolean;
  shippingName: string;
  shippingAddress: string;
  shippingState: string;
  shippingStateCode: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface CompanyProfile {
  name: string;
  address: string;
  gstin: string;
  state: string;
  stateCode: string;
  cin: string;
  pan: string;
  phone: string;
  email: string;
  website: string;
  bankName: string;
  accountNo: string;
  ifsc: string;
  branch: string;
  upiId: string;
  jurisdiction: string;
  declaration: string;
  signatoryLabel: string;
  logoDataUrl: string;
  signatureDataUrl: string;
}

export interface LineItem {
  id: string;
  itemCode: string;
  description: string;
  subDescription: string;
  batchNo: string;
  hsnSac: string;
  qty: number;
  unit: string;
  altQty: string;
  rate: number;
  discountPercent: number;
  gstRate: number;
}

export interface AdditionalCharge {
  id: string;
  label: string;
  amount: number;
  gstRate: number;
  isDeduction: boolean;
}

export type TaxMode = 'auto' | 'intra' | 'inter' | 'none';
export type NumberSystem = 'indian' | 'international';
export type FontScale = 'compact' | 'standard' | 'large';

export interface PrintConfig {
  // Header & Title
  invoiceTitle: string;
  copyLabel: string;
  showCopyLabel: boolean;
  showEInvoiceIrn: boolean;
  showCompanyLogo: boolean;

  // Company & Party Details
  showCompanyAddress: boolean;
  showCompanyGstin: boolean;
  showCompanyState: boolean;
  showCompanyCin: boolean;
  showCompanyContact: boolean;
  showCompanyPan: boolean;
  showConsignee: boolean;
  showBuyerGstin: boolean;
  showBuyerState: boolean;
  showPlaceOfSupply: boolean;

  // Voucher & Dispatch Grid (Right Side)
  showDeliveryNote: boolean;
  showPaymentTerms: boolean;
  showReferenceNo: boolean;
  showOtherReferences: boolean;
  showBuyerOrder: boolean;
  showDispatchDoc: boolean;
  showDispatchedThrough: boolean;
  showDestination: boolean;
  showLrRrNo: boolean;
  showVehicleNo: boolean;
  showTermsOfDelivery: boolean;

  // Line Item Table Columns
  showSlNo: boolean;
  showItemCode: boolean;
  showSubDescription: boolean;
  showBatchNo: boolean;
  showHsnColumn: boolean;
  showGstRateColumn: boolean;
  showAltQtyColumn: boolean;
  showRatePerUnit: boolean;
  showPerColumn: boolean;
  showDiscountColumn: boolean;
  extendVerticalLines: boolean;

  // Totals, Tax & Currency
  groupTaxBySlab: boolean;
  autoRoundOff: boolean;
  showAmountInWords: boolean;
  numberSystem: NumberSystem;
  currencySymbol: string;
  currencyWordsPrefix: string;
  showHsnSummaryTable: boolean;
  showTaxAmountInWords: boolean;

  // Footer & Page
  showBankDetails: boolean;
  showUpiDetails: boolean;
  showDeclaration: boolean;
  showCustomerSeal: boolean;
  showSignatoryBox: boolean;
  showSignatureImage: boolean;
  showJurisdiction: boolean;
  showComputerGeneratedNote: boolean;
  paperMarginMm: number;
  fontSizeScale: FontScale;
}

export interface Invoice {
  id: string;
  voucherNo: string;
  voucherDate: string; // YYYY-MM-DD
  irn: string;
  ackNo: string;
  ackDate: string;
  eWayBillNo: string;

  deliveryNote: string;
  paymentTerms: string;
  referenceNo: string;
  otherReferences: string;
  buyerOrderNo: string;
  buyerOrderDate: string;
  dispatchDocNo: string;
  deliveryNoteDate: string;
  dispatchedThrough: string;
  destination: string;
  lrRrNo: string;
  vehicleNo: string;
  termsOfDelivery: string;

  customerId: string;
  buyerName: string;
  buyerAddress: string;
  buyerGstin: string;
  buyerState: string;
  buyerStateCode: string;
  placeOfSupply: string;

  consigneeSameAsBuyer: boolean;
  consigneeName: string;
  consigneeAddress: string;
  consigneeGstin: string;
  consigneeState: string;
  consigneeStateCode: string;

  items: LineItem[];
  additionalCharges: AdditionalCharge[];
  taxMode: TaxMode;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export type AppView = 'studio' | 'bills' | 'customers' | 'company';
