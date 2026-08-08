export const DUMMY_USER = {
  id: '1',
  name: 'Adaeze Nwosu',
  firstName: 'Adaeze',
  email: 'adaeze@gmail.com',
  phone: '0812 345 6789',
  accountNumber: '2265372487',
  bankName: 'Easi Bank',
  balance: 248300,
  balanceHidden: false,
  avatar: null,
  tier: 'Tier 3',
};

export const DUMMY_CONTACTS = [
  {
    id: 'c1',
    name: 'Mayowa Adekunle',
    bankName: 'GTBank',
    accountNumber: '0123456789',
    lastAmount: 12000,
    lastDate: '2 days ago',
    avatar: 'MA',
    color: '#6C63FF',
  },
  {
    id: 'c2',
    name: 'Mayowa Bello',
    bankName: 'Access Bank',
    accountNumber: '9876543210',
    lastAmount: 5000,
    lastDate: '2 weeks ago',
    avatar: 'MB',
    color: '#FF4D6D',
  },
  {
    id: 'c3',
    name: 'Samuel Adeyemi',
    bankName: 'Zenith Bank',
    accountNumber: '3344556677',
    lastAmount: 25000,
    lastDate: '1 month ago',
    avatar: 'SA',
    color: '#00E5A0',
  },
  {
    id: 'c4',
    name: 'Tolani Abiodun',
    bankName: 'OPay',
    accountNumber: '9163065907',
    lastAmount: 8000,
    lastDate: '3 days ago',
    avatar: 'TA',
    color: '#FFB800',
  },
  {
    id: 'c5',
    name: 'Chioma Okafor',
    bankName: 'First Bank',
    accountNumber: '2211334455',
    lastAmount: 15000,
    lastDate: '5 days ago',
    avatar: 'CO',
    color: '#00D4FF',
  },
];

export type MessageType =
  | 'text'
  | 'recipient-disambiguation'
  | 'transaction-summary'
  | 'transaction-success'
  | 'spending-insight'
  | 'transaction-list'
  | 'typing';

export interface ChatMessage {
  id: string;
  role: 'user' | 'ai';
  type: MessageType;
  text?: string;
  timestamp: string;
  data?: any;
}

export const DUMMY_MESSAGES: ChatMessage[] = [
  {
    id: 'm1',
    role: 'ai',
    type: 'text',
    text: "Hey Adaeze! 👋 I'm Easi, your banking assistant. You can send money, check spending, and manage your account just by chatting. What can I help you with today?",
    timestamp: '10:00 AM',
  },
  {
    id: 'm2',
    role: 'user',
    type: 'text',
    text: 'Send 12k to Mayowa',
    timestamp: '10:01 AM',
  },
  {
    id: 'm3',
    role: 'ai',
    type: 'text',
    text: "I found two Mayowas in your history 👀 Which one did you mean?",
    timestamp: '10:01 AM',
  },
  {
    id: 'm4',
    role: 'ai',
    type: 'recipient-disambiguation',
    timestamp: '10:01 AM',
    data: {
      amount: 12000,
      recipients: [DUMMY_CONTACTS[0], DUMMY_CONTACTS[1]],
    },
  },
  {
    id: 'm5',
    role: 'user',
    type: 'text',
    text: 'Mayowa Adekunle — GTBank',
    timestamp: '10:02 AM',
  },
  {
    id: 'm6',
    role: 'ai',
    type: 'transaction-summary',
    timestamp: '10:02 AM',
    data: {
      recipient: DUMMY_CONTACTS[0],
      amount: 12000,
      fee: 10.75,
      status: 'pending',
    },
  },
  {
    id: 'm7',
    role: 'user',
    type: 'text',
    text: 'proceed',
    timestamp: '10:03 AM',
  },
  {
    id: 'm8',
    role: 'ai',
    type: 'transaction-success',
    timestamp: '10:03 AM',
    data: {
      recipient: DUMMY_CONTACTS[0],
      amount: 12000,
      reference: 'EAS-2024-7834621',
    },
  },
  {
    id: 'm9',
    role: 'user',
    type: 'text',
    text: 'How much have I spent on data this year?',
    timestamp: '10:05 AM',
  },
  {
    id: 'm10',
    role: 'ai',
    type: 'spending-insight',
    timestamp: '10:05 AM',
    data: {
      category: 'Data',
      emoji: '📡',
      summary:
        "You've spent about ₦120k on data this year — ₦12k this month, ₦15k last month. You even hit ₦60k in one go back in February 😄 (must've been a good month!)",
      total: 120000,
      thisMonth: 12000,
      lastMonth: 15000,
      chartData: [8000, 15000, 60000, 9000, 12000, 7000, 5000, 8000, 10000, 11000, 12000, 15000],
    },
  },
];

// ─── Rich transaction data ───────────────────────────────────────────────────
export interface Transaction {
  id: string;
  type: 'debit' | 'credit';
  name: string;
  bank: string;
  accountNumber?: string;
  amount: number;
  category: string;
  categoryIcon: string;
  categoryColor: string;
  date: string;
  dateISO: string;
  reference: string;
  narration: string;
  balanceAfter: number;
  status: 'success' | 'pending' | 'failed';
  fee?: number;
}

export const DUMMY_TRANSACTIONS: Transaction[] = [
  {
    id: 't1',
    type: 'debit',
    name: 'Mayowa Adekunle',
    bank: 'GTBank',
    accountNumber: '0123456789',
    amount: 12000,
    category: 'Transfer',
    categoryIcon: 'arrow-up-circle',
    categoryColor: '#6C63FF',
    date: 'Today, 10:03 AM',
    dateISO: '2026-07-22T10:03:00',
    reference: 'EAS-2024-7834621',
    narration: 'Transfer to Mayowa Adekunle',
    balanceAfter: 248300,
    status: 'success',
    fee: 10.75,
  },
  {
    id: 't2',
    type: 'credit',
    name: 'Salary – Tech Corp',
    bank: 'Payroll',
    amount: 450000,
    category: 'Salary',
    categoryIcon: 'briefcase',
    categoryColor: '#00E5A0',
    date: 'Yesterday, 9:00 AM',
    dateISO: '2026-07-21T09:00:00',
    reference: 'SAL-JUL-2026',
    narration: 'Monthly salary – July 2026',
    balanceAfter: 260300,
    status: 'success',
  },
  {
    id: 't3',
    type: 'debit',
    name: 'MTN Data',
    bank: 'MTN Nigeria',
    amount: 12000,
    category: 'Data',
    categoryIcon: 'wifi',
    categoryColor: '#FFB800',
    date: 'Jul 20, 2:15 PM',
    dateISO: '2026-07-20T14:15:00',
    reference: 'MTN-DATA-4521',
    narration: 'MTN 30GB data bundle',
    balanceAfter: 248000,
    status: 'success',
    fee: 0,
  },
  {
    id: 't4',
    type: 'debit',
    name: 'Chioma Okafor',
    bank: 'First Bank',
    accountNumber: '2211334455',
    amount: 15000,
    category: 'Transfer',
    categoryIcon: 'arrow-up-circle',
    categoryColor: '#6C63FF',
    date: 'Jul 18, 11:30 AM',
    dateISO: '2026-07-18T11:30:00',
    reference: 'EAS-2024-7821344',
    narration: 'Transfer to Chioma Okafor',
    balanceAfter: 192000,
    status: 'success',
    fee: 10.75,
  },
  {
    id: 't5',
    type: 'debit',
    name: 'Bolt',
    bank: '',
    amount: 3500,
    category: 'Transport',
    categoryIcon: 'car',
    categoryColor: '#00D4FF',
    date: 'Jul 17, 7:45 PM',
    dateISO: '2026-07-17T19:45:00',
    reference: 'BOLT-TXN-9981',
    narration: 'Bolt ride – Lekki to VI',
    balanceAfter: 207000,
    status: 'success',
    fee: 0,
  },
  {
    id: 't6',
    type: 'debit',
    name: 'Shoprite',
    bank: '',
    amount: 24600,
    category: 'Shopping',
    categoryIcon: 'cart',
    categoryColor: '#FF4D6D',
    date: 'Jul 15, 3:20 PM',
    dateISO: '2026-07-15T15:20:00',
    reference: 'SHOP-TXN-3321',
    narration: 'Shoprite Lekki – groceries',
    balanceAfter: 210500,
    status: 'success',
    fee: 0,
  },
  {
    id: 't7',
    type: 'credit',
    name: 'Samuel Adeyemi',
    bank: 'Zenith Bank',
    accountNumber: '3344556677',
    amount: 20000,
    category: 'Transfer',
    categoryIcon: 'arrow-down-circle',
    categoryColor: '#00E5A0',
    date: 'Jul 14, 6:10 PM',
    dateISO: '2026-07-14T18:10:00',
    reference: 'ZEN-2024-112233',
    narration: 'Transfer from Samuel Adeyemi',
    balanceAfter: 235100,
    status: 'success',
  },
  {
    id: 't8',
    type: 'debit',
    name: 'DSTV',
    bank: '',
    amount: 18900,
    category: 'Bills',
    categoryIcon: 'tv',
    categoryColor: '#A855F7',
    date: 'Jul 12, 10:00 AM',
    dateISO: '2026-07-12T10:00:00',
    reference: 'DSTV-SUB-7744',
    narration: 'DSTV Compact Plus – monthly',
    balanceAfter: 215100,
    status: 'success',
    fee: 0,
  },
  {
    id: 't9',
    type: 'debit',
    name: 'Tolani Abiodun',
    bank: 'OPay',
    accountNumber: '9163065907',
    amount: 8000,
    category: 'Transfer',
    categoryIcon: 'arrow-up-circle',
    categoryColor: '#6C63FF',
    date: 'Jul 10, 1:30 PM',
    dateISO: '2026-07-10T13:30:00',
    reference: 'EAS-2024-7798820',
    narration: 'Transfer to Tolani Abiodun',
    balanceAfter: 234000,
    status: 'success',
    fee: 10.75,
  },
  {
    id: 't10',
    type: 'debit',
    name: 'Airtel Airtime',
    bank: '',
    amount: 2000,
    category: 'Airtime',
    categoryIcon: 'call',
    categoryColor: '#FFB800',
    date: 'Jul 8, 8:00 AM',
    dateISO: '2026-07-08T08:00:00',
    reference: 'AIR-ATM-5541',
    narration: 'Airtel airtime top-up',
    balanceAfter: 242000,
    status: 'success',
    fee: 0,
  },
];

// ─── Chat history sessions ────────────────────────────────────────────────────
export interface ChatSession {
  id: string;
  title: string;
  preview: string;
  timestamp: string;
  unread: boolean;
  tags: string[];
}

export const DUMMY_CHAT_SESSIONS: ChatSession[] = [
  {
    id: 'cs1',
    title: 'Today',
    preview: 'How much have I spent on data this year?',
    timestamp: '10:05 AM',
    unread: false,
    tags: ['Active'],
  },
  {
    id: 'cs2',
    title: 'Send to Samuel & Tolani',
    preview: 'Transfer ₦12k to Samuel and Tolani Abiodun confirmed',
    timestamp: 'Yesterday',
    unread: false,
    tags: ['Transfer'],
  },
  {
    id: 'cs3',
    title: 'Monthly spending review',
    preview: "You've spent ₦87k this month — mostly groceries and transport",
    timestamp: 'Jul 20',
    unread: false,
    tags: ['Insight'],
  },
  {
    id: 'cs4',
    title: 'Salary arrived!',
    preview: '₦450,000 credited from Tech Corp. Balance updated.',
    timestamp: 'Jul 21',
    unread: false,
    tags: ['Credit'],
  },
  {
    id: 'cs5',
    title: 'DSTV subscription',
    preview: 'Compact Plus — ₦18,900 paid successfully',
    timestamp: 'Jul 12',
    unread: false,
    tags: ['Bills'],
  },
  {
    id: 'cs6',
    title: 'Snap-to-Pay attempt',
    preview: "I couldn't read the account clearly — try better lighting",
    timestamp: 'Jul 10',
    unread: false,
    tags: ['Snap'],
  },
];

export const QUICK_ACTIONS = [
  { id: 'q1', label: 'Send Money', icon: 'arrow-up-circle', color: '#6C63FF' },
  { id: 'q2', label: 'Check Balance', icon: 'eye', color: '#00E5A0' },
  { id: 'q3', label: 'Transactions', icon: 'list', color: '#FFB800' },
  { id: 'q4', label: 'Spending', icon: 'pie-chart', color: '#00D4FF' },
];

export const SUGGESTED_PROMPTS = [
  'Send ₦5k to Samuel',
  'Show my last 5 transactions',
  'How much did I spend this month?',
  'Pay Tolani ₦8,000',
  "What's my balance?",
];
