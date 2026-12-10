import { outreachReports as fallbackOutreachReports } from '@/data/outreachReports';
import type { CustomForm, CustomFormSubmission } from '@/types/forms';

export type { CustomForm, CustomFormSubmission };

// Dynamically resolve API URL: client-side always uses relative '/api' on the active host
function getApiUrl(): string {
  if (typeof window !== 'undefined') {
    return '/api';
  }
  const rawApiUrl = process.env.NEXTAUTH_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api';
  return rawApiUrl.endsWith('/api') ? rawApiUrl : `${rawApiUrl.replace(/\/+$/, '')}/api`;
}

const API_URL = getApiUrl();

const IMAGE_EXT_REGEX = /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif|svg)$/i;
const NON_CANVAS_IMAGE_REGEX = /\.(svg|gif)$/i;

function isImageFile(file: File): boolean {
  const mime = (file.type || '').toLowerCase();
  if (mime.startsWith('image/')) return true;
  return IMAGE_EXT_REGEX.test(file.name || '');
}

function isCompressibleRasterImage(file: File): boolean {
  const mime = (file.type || '').toLowerCase();
  if (mime === 'image/svg+xml' || mime === 'image/gif') return false;
  if (NON_CANVAS_IMAGE_REGEX.test(file.name || '')) return false;
  return isImageFile(file);
}

async function parseApiError(res: Response, fallbackPrefix: string): Promise<string> {
  const rawText = await res.text().catch(() => '');
  let message = `${fallbackPrefix} (${res.status})`;
  try {
    const parsed = JSON.parse(rawText);
    if (parsed?.error) return String(parsed.error);
  } catch {
    if (res.status === 413) {
      return 'Payload exceeds the 4.5MB upload limit. Please use smaller files or fewer inline attachments.';
    }
    if (res.status === 504) {
      return 'Server timed out while processing the request on a slow connection. Please retry.';
    }
    if (rawText) {
      return `${message}: ${rawText.slice(0, 180)}`;
    }
  }
  return message;
}

async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit & { timeoutMs?: number } = {}
): Promise<Response> {
  const { timeoutMs = 45000, signal, ...rest } = init;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('Request timed out')), timeoutMs);
  if (signal) {
    if (signal.aborted) {
      controller.abort(signal.reason);
    } else {
      signal.addEventListener('abort', () => controller.abort(signal.reason), { once: true });
    }
  }
  try {
    return await fetch(input, { ...rest, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function postFormWithProgress(
  url: string,
  formData: FormData,
  timeoutMs: number,
  onProgress?: (pct: number) => void
): Promise<{ status: number; ok: boolean; bodyText: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url, true);
    xhr.timeout = timeoutMs;

    if (xhr.upload && onProgress) {
      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && ev.total > 0) {
          onProgress(Math.min(99, Math.round((ev.loaded / ev.total) * 100)));
        }
      };
    }

    xhr.onload = () => {
      resolve({
        status: xhr.status,
        ok: xhr.status >= 200 && xhr.status < 300,
        bodyText: xhr.responseText || '',
      });
    };
    xhr.onerror = () => reject(new Error('Network connection error during upload'));
    xhr.ontimeout = () => reject(new Error('Upload timed out due to slow connection'));
    xhr.onabort = () => reject(new Error('Upload was aborted'));
    xhr.send(formData);
  });
}

const waitMs = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export interface DashboardStats {
  totalFundsRaisedNGN: number;
  totalFundsRaisedUSD: number;
  totalDonationsCount: number;
  activeProjectsCount: number;
  totalVolunteersCount: number;
  pendingScholarships: number;
  pendingSkillApps: number;
  publishedBlogsCount: number;
  totalAccountBalanceNGN: number;
  totalAccountBalanceUSD: number;
}

export interface BlogCategory {
  id: number;
  name: string;
  slug: string;
  description?: string;
  color?: string;
  postCount?: number;
  createdAt?: string;
}

export interface BlogTag {
  id: number;
  name: string;
  slug: string;
  postCount?: number;
  createdAt?: string;
}

export interface BlogItem {
  id?: number;
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  category: string;
  categoryId?: number;
  tags?: string[];
  region: string;
  imageUrl: string;
  authorName: string;
  authorRole?: string;
  authorAvatar?: string;
  readTime: string;
  dateDisplay: string;
  day?: string;
  month?: string;
  likes: number;
  status: 'published' | 'draft' | 'archived';
  createdAt?: string;
  updatedAt?: string;
}

export interface DonationItem {
  id?: number;
  donorName: string;
  donorEmail?: string;
  donorPhone?: string;
  amount: number;
  currency: string;
  campaign: string;
  paymentMethod: string;
  reference?: string;
  status: 'completed' | 'pending' | 'failed';
  anonymous: boolean;
  notes?: string;
  donatedAt: string;
}

export interface VolunteerItem {
  id?: number;
  fullName: string;
  email: string;
  phone: string;
  country?: string;
  location: string;
  interestArea: string;
  availability: string;
  skillsExperience: string;
  resumeUrl?: string;
  status: 'new' | 'contacted' | 'approved' | 'active' | 'inactive';
  notes?: string;
  createdAt?: string;
}

export interface PartnerItem {
  id?: number;
  organizationName: string;
  partnerType: string;
  contactPerson: string;
  email: string;
  phone?: string;
  country?: string;
  city?: string;
  website?: string;
  partnershipInterest?: string;
  focusArea?: string;
  message?: string;
  status: 'new' | 'under_review' | 'contacted' | 'active' | 'declined';
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface BeneficiaryItem {
  id?: number;
  fullName: string;
  category: 'Primary' | 'Secondary' | 'Tertiary' | 'Skills' | string;
  institution: string;
  classLevel: string;
  yearAwarded: string;
  awardStatus: 'Active' | 'Graduated' | 'Ongoing' | string;
  bioStory?: string;
  imageUrl?: string;
  location?: string;
  gender?: string;
  featured?: boolean;
  sortOrder?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface GalleryMediaItem {
  id?: number;
  title: string;
  category: string; // 'Vocational Skills' | 'Maternal Dignity' | 'Academic Scholarships' | 'Rwanda Mission' | 'Community Relief' | 'Annual Milestones'
  mediaUrl: string;
  mediaType?: 'image' | 'video';
  caption?: string;
  eventDate?: string; // e.g. "2024-08-15" or "August 2024"
  year: number;
  region: 'Global' | 'Nigeria' | 'Rwanda' | 'USA';
  location?: string;
  albumTitle?: string;
  featured?: boolean;
  orderIndex?: number;
  status: 'published' | 'draft' | 'archived';
  photos?: { url: string; caption?: string; title?: string }[];
  createdAt?: string;
  updatedAt?: string;
}

export interface OutreachBeneficiaryMetric {
  label: string;
  count: string;
}

export interface OutreachFinancialItem {
  item: string;
  amount: string;
}

export interface OutreachFinancials {
  totalReceived: string;
  totalSpent: string;
  items: OutreachFinancialItem[];
}

export interface OutreachDocumentItem {
  title: string;
  image: string;
  type: 'report' | 'award' | 'flyer' | 'photo';
}

export interface OutreachReportItem {
  id?: number | string;
  slug: string;
  title: string;
  theme?: string;
  eventDate: string;
  year: number;
  venue: string;
  location: string;
  category: string;
  summary: string;
  objectives: string[];
  keyActivities: string[];
  complianceAndObservations?: string[];
  nextSteps?: string[];
  impactMetrics: OutreachBeneficiaryMetric[];
  financials?: OutreachFinancials | null;
  delegationAndVolunteers: { name: string; role: string }[];
  signedBy: { name: string; title: string };
  documents: OutreachDocumentItem[];
  showFinancials?: boolean;
  showDocuments?: boolean;
  featured?: boolean;
  orderIndex?: number;
  status?: 'published' | 'draft' | 'archived';
  createdAt?: string;
  updatedAt?: string;
}

export interface CharityProjectItem {
  id?: number;
  title: string;
  slug: string;
  category: string;
  description: string;
  targetAmount: number;
  raisedAmount: number;
  currency: string;
  location: string;
  beneficiariesCount: number;
  imageUrl: string;
  imageUrls?: string[];
  status: 'active' | 'completed' | 'upcoming' | 'paused' | 'planned';
  startDate?: string;
  endDate?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ScholarshipItem {
  id?: number;
  applicantName: string;
  fullName?: string;
  scholarshipType?: string;
  email: string;
  phone: string;
  country?: string;
  dateOfBirth?: string;
  gender?: string;
  stateOfOrigin?: string;
  lga?: string;
  institutionName: string;
  courseOfStudy: string;
  currentLevel: string;
  cgpa: string;
  amountRequested: number;
  reasonForAid: string;
  documentUrl?: string;
  status: 'pending' | 'under_review' | 'approved' | 'disbursed' | 'rejected';
  reviewerNotes?: string;
  createdAt?: string;
}

export interface SkillAppItem {
  id?: number;
  applicantName: string;
  fullName?: string;
  email: string;
  phone: string;
  country?: string;
  gender?: string;
  address?: string;
  tradeSelected: string;
  chosenProgram?: string;
  centerLocation?: string;
  educationLevel?: string;
  employmentStatus?: string;
  statementOfPurpose?: string;
  documentUrl?: string;
  status: 'pending' | 'interview_scheduled' | 'enrolled' | 'graduated' | 'rejected';
  intakeBatch?: string;
  notes?: string;
  createdAt?: string;
}

export interface FinancialAccountItem {
  id?: number;
  accountName: string;
  accountNumber: string;
  bankName: string;
  currency: string;
  balance: number;
  type: string;
  status: string;
}

export interface FinancialTxItem {
  id?: number;
  accountId?: number;
  accountName?: string;
  transactionType: 'inflow' | 'outflow';
  category: string;
  amount: number;
  currency: string;
  description: string;
  reference?: string;
  relatedProjectId?: number;
  transactionDate: string;
  receiptUrl?: string;
}

export interface FinancialSummary {
  totalNGNBalance: number;
  totalUSDBalance: number;
  totalNGNInflow: number;
  totalNGNOutflow: number;
  totalUSDInflow: number;
  totalUSDOutflow: number;
}

export interface PopupSettings {
  id?: number;
  isEnabled: boolean;
  delaySeconds: number;
  headline: string;
  subheadline: string;
  ctaText: string;
  showOnMobile: boolean;
  selectedProjectIds?: number[];
  projects?: CharityProjectItem[];
  updatedAt?: string;
}

export interface FormSettingItem {
  id: number;
  formKey: string;
  formName: string;
  isVisible: boolean;
  intakeStatus: 'open' | 'paused';
  pauseNoticeTitle?: string;
  pauseNoticeMessage?: string;
  updatedBy?: number;
  updatedAt?: string;
}

// Safe fetch wrapper with timeout
async function apiFetch<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const base = getApiUrl();
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const url = `${base}${cleanEndpoint}`;
  try {
    const res = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options?.headers || {}),
      },
      cache: 'no-store',
    });
    if (!res.ok) {
      throw new Error(`API error ${res.status}: ${await res.text()}`);
    }
    return (await res.json()) as T;
  } catch (err) {
    console.warn(`API call failed for ${endpoint}:`, err);
    throw err;
  }
}

export const api = {
  // Overview
  async getDashboardOverview(): Promise<DashboardStats> {
    return apiFetch<DashboardStats>('/dashboard/overview');
  },

  // Blogs
  async getBlogs(filters?: { status?: string; category?: string; tag?: string; search?: string } | string): Promise<BlogItem[]> {
    const params = new URLSearchParams();
    if (typeof filters === 'string') {
      if (filters) params.append('status', filters);
    } else if (filters) {
      if (filters.status) params.append('status', filters.status);
      if (filters.category) params.append('category', filters.category);
      if (filters.tag) params.append('tag', filters.tag);
      if (filters.search) params.append('search', filters.search);
    }
    const query = params.toString() ? `?${params.toString()}` : '';

    try {
      return await apiFetch<BlogItem[]>(`/blogs${query}`);
    } catch {
      try {
        const baseUrl = typeof window === 'undefined' ? (process.env.NEXTAUTH_URL || 'http://localhost:3000') : '';
        const res = await fetch(`${baseUrl}/api/blogs${query}`, { cache: 'no-store' });
        if (res.ok) return await res.json();
      } catch (err) {
        console.warn('Fallback to /api/blogs failed:', err);
      }
      return [];
    }
  },
  async getBlogBySlug(idOrSlug: string): Promise<BlogItem> {
    try {
      return await apiFetch<BlogItem>(`/blogs/${encodeURIComponent(idOrSlug)}`);
    } catch {
      try {
        const baseUrl = typeof window === 'undefined' ? (process.env.NEXTAUTH_URL || 'http://localhost:3000') : '';
        const res = await fetch(`${baseUrl}/api/blogs/${encodeURIComponent(idOrSlug)}`, { cache: 'no-store' });
        if (res.ok) return await res.json();
      } catch (err) {
        console.warn(`Fallback to /api/blogs/${idOrSlug} failed:`, err);
      }
      throw new Error(`Blog post not found: ${idOrSlug}`);
    }
  },
  async createBlog(data: Partial<BlogItem>): Promise<BlogItem> {
    try {
      return await apiFetch<BlogItem>('/blogs', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    } catch {
      const res = await fetch('/api/blogs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      return await res.json();
    }
  },
  async updateBlog(id: number, data: Partial<BlogItem>): Promise<any> {
    try {
      return await apiFetch(`/blogs/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    } catch {
      const res = await fetch(`/api/blogs/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      return await res.json();
    }
  },
  async deleteBlog(id: number): Promise<any> {
    try {
      return await apiFetch(`/blogs/${id}`, { method: 'DELETE' });
    } catch {
      return await fetch(`/api/blogs/${id}`, { method: 'DELETE' });
    }
  },
  async likeBlog(id: number): Promise<{ success: boolean; likes: number }> {
    return apiFetch<{ success: boolean; likes: number }>(`/blogs/${id}/like`, { method: 'POST' });
  },

  // Blog Categories
  async getBlogCategories(): Promise<BlogCategory[]> {
    try {
      return await apiFetch<BlogCategory[]>('/blogs/categories');
    } catch {
      try {
        const res = await fetch('/api/blogs/categories', { cache: 'no-store' });
        if (res.ok) return await res.json();
      } catch {}
      return [];
    }
  },
  async createBlogCategory(data: Partial<BlogCategory>): Promise<BlogCategory> {
    try {
      return await apiFetch<BlogCategory>('/blogs/categories', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    } catch {
      const res = await fetch('/api/blogs/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      return await res.json();
    }
  },
  async updateBlogCategory(id: number, data: Partial<BlogCategory>): Promise<BlogCategory> {
    try {
      return await apiFetch<BlogCategory>(`/blogs/categories/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    } catch {
      const res = await fetch('/api/blogs/categories', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, ...data }),
      });
      return await res.json();
    }
  },
  async deleteBlogCategory(id: number): Promise<any> {
    try {
      return await apiFetch(`/blogs/categories/${id}`, { method: 'DELETE' });
    } catch {
      return await fetch(`/api/blogs/categories?id=${id}`, { method: 'DELETE' });
    }
  },

  // Blog Tags
  async getBlogTags(): Promise<BlogTag[]> {
    try {
      return await apiFetch<BlogTag[]>('/blogs/tags');
    } catch {
      try {
        const res = await fetch('/api/blogs/tags', { cache: 'no-store' });
        if (res.ok) return await res.json();
      } catch {}
      return [];
    }
  },
  async createBlogTag(data: { name: string; slug?: string }): Promise<BlogTag> {
    try {
      return await apiFetch<BlogTag>('/blogs/tags', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    } catch {
      const res = await fetch('/api/blogs/tags', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      return await res.json();
    }
  },
  async deleteBlogTag(id: number): Promise<any> {
    try {
      return await apiFetch(`/blogs/tags/${id}`, { method: 'DELETE' });
    } catch {
      return await fetch(`/api/blogs/tags?id=${id}`, { method: 'DELETE' });
    }
  },

  // Donations
  async getDonations(currency?: string, campaign?: string): Promise<DonationItem[]> {
    const params = new URLSearchParams();
    if (currency) params.append('currency', currency);
    if (campaign) params.append('campaign', campaign);
    const query = params.toString() ? `?${params.toString()}` : '';
    return apiFetch<DonationItem[]>(`/donations${query}`);
  },
  async createDonation(data: Partial<DonationItem>): Promise<DonationItem> {
    const res = await apiFetch<DonationItem>('/donations', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    this.notifyFormCompletion({
      formType: 'donation',
      formTitle: 'Direct Giving & Donation',
      submitterName: data.donorName || (data.anonymous ? 'Anonymous Donor' : 'Supporter'),
      submitterEmail: data.donorEmail || '',
      submitterPhone: data.donorPhone,
      country: 'Global',
      details: {
        'Donation ID': res.id,
        'Amount': `${data.amount} ${data.currency || 'NGN'}`,
        'Campaign': data.campaign,
        'Payment Method': data.paymentMethod,
        'Payment Reference': data.reference,
        'Status': data.status || 'completed',
        'Anonymous': data.anonymous ? 'Yes' : 'No',
        'Notes': data.notes,
      },
      submittedAt: res.donatedAt || new Date().toISOString(),
    }).catch((e) => console.warn('Donation notification error:', e));
    return res;
  },
  async deleteDonation(id: number): Promise<any> {
    return apiFetch(`/donations/${id}`, { method: 'DELETE' });
  },
  async getDonationStats(): Promise<any> {
    return apiFetch('/donations/stats');
  },

  // Volunteers
  async getVolunteers(status?: string, interest?: string): Promise<VolunteerItem[]> {
    const params = new URLSearchParams();
    if (status && status !== 'All') params.append('status', status);
    if (interest && interest !== 'All') params.append('interest', interest);
    const query = params.toString() ? `?${params.toString()}` : '';
    try {
      return await apiFetch<VolunteerItem[]>(`/volunteers${query}`);
    } catch (err) {
      console.warn('Could not fetch remote volunteers:', err);
      return [];
    }
  },
  async createVolunteer(data: Partial<VolunteerItem>): Promise<VolunteerItem> {
    const res = await apiFetch<VolunteerItem>('/volunteers', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    this.notifyFormCompletion({
      formType: 'volunteer',
      formTitle: 'Volunteer Sign-up & Network',
      submitterName: data.fullName || 'Volunteer Applicant',
      submitterEmail: data.email || '',
      submitterPhone: data.phone,
      country: data.country || 'Nigeria',
      details: {
        'Volunteer ID': res.id,
        'Location': data.location,
        'Interest Area': data.interestArea,
        'Availability': data.availability,
        'Skills & Experience': data.skillsExperience,
        'Resume URL': data.resumeUrl,
      },
      submittedAt: res.createdAt || new Date().toISOString(),
    }).catch((e) => console.warn('Volunteer notification error:', e));
    return res;
  },
  async updateVolunteerStatus(id: number, status: string, notes?: string): Promise<any> {
    return apiFetch(`/volunteers/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, notes }),
    });
  },
  async deleteVolunteer(id: number): Promise<any> {
    return apiFetch(`/volunteers/${id}`, { method: 'DELETE' });
  },

  // Partners Management
  async getPartners(status?: string, country?: string, type?: string): Promise<PartnerItem[]> {
    const params = new URLSearchParams();
    if (status && status !== 'All') params.append('status', status);
    if (country && country !== 'All') params.append('country', country);
    if (type && type !== 'All') params.append('type', type);
    const query = params.toString() ? `?${params.toString()}` : '';
    try {
      return await apiFetch<PartnerItem[]>(`/partners${query}`);
    } catch (err) {
      console.warn('Could not fetch remote partners:', err);
      return [];
    }
  },
  async createPartner(data: Omit<PartnerItem, 'id' | 'createdAt' | 'updatedAt'>): Promise<PartnerItem> {
    const res = await apiFetch<PartnerItem>('/partners', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    this.notifyFormCompletion({
      formType: 'partner',
      formTitle: 'Strategic Partner Inquiry',
      submitterName: data.contactPerson || data.organizationName,
      submitterEmail: data.email,
      submitterPhone: data.phone,
      country: data.country || 'Nigeria',
      details: {
        'Partner ID': res.id,
        'Organization Name': data.organizationName,
        'Partner Type': data.partnerType,
        'City': data.city,
        'Website': data.website,
        'Partnership Interest': data.partnershipInterest,
        'Proposal Message': data.message,
      },
      submittedAt: res.createdAt || new Date().toISOString(),
    }).catch((e) => console.warn('Partner notification error:', e));
    return res;
  },
  async updatePartnerStatus(id: number, status: string, notes?: string): Promise<any> {
    return apiFetch(`/partners/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, notes }),
    });
  },
  async deletePartner(id: number): Promise<any> {
    return apiFetch(`/partners/${id}`, { method: 'DELETE' });
  },

  // Scholarship Beneficiaries Management
  async getBeneficiaries(category?: string, status?: string): Promise<BeneficiaryItem[]> {
    const params = new URLSearchParams();
    if (category && category !== 'All') params.append('category', category);
    if (status && status !== 'All') params.append('status', status);
    const query = params.toString() ? `?${params.toString()}` : '';
    try {
      return await apiFetch<BeneficiaryItem[]>(`/beneficiaries${query}`);
    } catch (err) {
      console.warn('Could not fetch remote beneficiaries:', err);
      return [];
    }
  },
  async createBeneficiary(data: Partial<BeneficiaryItem>): Promise<BeneficiaryItem> {
    return await apiFetch<BeneficiaryItem>('/beneficiaries', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
  async updateBeneficiary(id: number, data: Partial<BeneficiaryItem>): Promise<BeneficiaryItem> {
    return await apiFetch<BeneficiaryItem>(`/beneficiaries/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },
  async deleteBeneficiary(id: number): Promise<any> {
    return await apiFetch(`/beneficiaries/${id}`, { method: 'DELETE' });
  },

  // Gallery Media Management
  async getGalleryMedia(category?: string, year?: string, region?: string, search?: string, status?: string): Promise<GalleryMediaItem[]> {
    const params = new URLSearchParams();
    if (category && category !== 'All') params.append('category', category);
    if (year && year !== 'All') params.append('year', year);
    if (region && region !== 'All') params.append('region', region);
    if (search) params.append('search', search);
    if (status && status !== 'All') params.append('status', status);
    const query = params.toString() ? `?${params.toString()}` : '';

    if (typeof window !== 'undefined') {
      try {
        const res = await fetch(`/api/gallery${query}`, { cache: 'no-store' });
        if (res.ok) return await res.json();
      } catch {}
    }

    try {
      return await apiFetch<GalleryMediaItem[]>(`/gallery${query}`);
    } catch {
      try {
        const baseUrl = typeof window === 'undefined' ? (process.env.NEXTAUTH_URL || 'http://localhost:3000') : '';
        const res = await fetch(`${baseUrl}/api/gallery${query}`, { cache: 'no-store' });
        if (res.ok) return await res.json();
      } catch (err) {
        console.warn('Fallback to /api/gallery failed:', err);
      }
      return [];
    }
  },
  async createGalleryMedia(data: Omit<GalleryMediaItem, 'id' | 'createdAt' | 'updatedAt'>): Promise<GalleryMediaItem> {
    if (typeof window !== 'undefined') {
      const bodyStr = JSON.stringify(data);
      if (bodyStr.length > 4.2 * 1024 * 1024) {
        throw new Error('Album payload is too large to save. Please re-upload any failed photos instead of saving inline images.');
      }
      const res = await fetchWithTimeout('/api/gallery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: bodyStr,
        timeoutMs: 60000,
      });
      if (!res.ok) {
        throw new Error(await parseApiError(res, 'Failed to create media asset'));
      }
      return await res.json();
    }

    return await apiFetch<GalleryMediaItem>('/gallery', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
  async updateGalleryMedia(id: number | string, data: Partial<GalleryMediaItem>): Promise<GalleryMediaItem> {
    if (typeof window !== 'undefined') {
      const bodyStr = JSON.stringify(data);
      if (bodyStr.length > 4.2 * 1024 * 1024) {
        throw new Error('Album payload is too large to save. Please re-upload any failed photos instead of saving inline images.');
      }
      const res = await fetchWithTimeout(`/api/gallery/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: bodyStr,
        timeoutMs: 60000,
      });
      if (!res.ok) {
        throw new Error(await parseApiError(res, 'Failed to update media asset'));
      }
      return await res.json();
    }

    return await apiFetch<GalleryMediaItem>(`/gallery/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },
  async deleteGalleryMedia(id: number | string, albumTitle?: string): Promise<any> {
    const qs = new URLSearchParams();
    if (id) qs.append('id', String(id));
    if (albumTitle) qs.append('albumTitle', albumTitle);
    const queryString = `?${qs.toString()}`;

    // 1. In browser or locally, try relative Next.js API route first
    if (typeof window !== 'undefined') {
      try {
        const res = await fetch(`/api/gallery/${id}`, { method: 'DELETE' });
        if (res.ok) return await res.json();
      } catch {}

      try {
        const res = await fetch(`/api/gallery${queryString}`, { method: 'DELETE' });
        if (res.ok) return await res.json();
      } catch {}
    }

    // 2. Try apiFetch
    try {
      return await apiFetch(`/gallery/${id}`, { method: 'DELETE' });
    } catch (err: any) {
      // 3. Fallback to direct fetch
      try {
        const baseUrl = typeof window === 'undefined' ? (process.env.NEXTAUTH_URL || 'http://localhost:3000') : '';
        let res = await fetch(`${baseUrl}/api/gallery/${id}`, { method: 'DELETE' });
        if (!res.ok) {
          res = await fetch(`${baseUrl}/api/gallery${queryString}`, { method: 'DELETE' });
        }
        if (res.ok) return await res.json();
      } catch {}

      console.warn(`Failed to delete gallery media ${id}:`, err);
      throw new Error(`Failed to delete media asset (ID: ${id}): ${err?.message || err}`);
    }
  },

  // Outreach Reports
  async getOutreachReports(filters?: { category?: string; year?: string; status?: string; search?: string }): Promise<OutreachReportItem[]> {
    const params = new URLSearchParams();
    if (filters?.category && filters.category !== 'All') params.append('category', filters.category);
    if (filters?.year && filters.year !== 'All') params.append('year', filters.year);
    if (filters?.status && filters.status !== 'All') params.append('status', filters.status);
    if (filters?.search) params.append('search', filters.search);
    const query = params.toString() ? `?${params.toString()}` : '';

    if (typeof window !== 'undefined') {
      try {
        const res = await fetch(`/api/outreach-reports${query}`);
        if (res.ok) return await res.json();
      } catch {}
    }

    try {
      return await apiFetch<OutreachReportItem[]>(`/outreach-reports${query}`);
    } catch {
      try {
        const baseUrl = typeof window === 'undefined' ? (process.env.NEXTAUTH_URL || 'http://localhost:3000') : '';
        const res = await fetch(`${baseUrl}/api/outreach-reports${query}`, { cache: 'no-store' });
        if (res.ok) return await res.json();
      } catch {}
      return fallbackOutreachReports as unknown as OutreachReportItem[];
    }
  },

  async getOutreachReport(idOrSlug: string | number): Promise<OutreachReportItem> {
    if (typeof window !== 'undefined') {
      try {
        const res = await fetch(`/api/outreach-reports/${idOrSlug}`);
        if (res.ok) return await res.json();
      } catch {}
    }

    try {
      return await apiFetch<OutreachReportItem>(`/outreach-reports/${idOrSlug}`);
    } catch {
      const baseUrl = typeof window === 'undefined' ? (process.env.NEXTAUTH_URL || 'http://localhost:3000') : '';
      const res = await fetch(`${baseUrl}/api/outreach-reports/${idOrSlug}`, { cache: 'no-store' });
      if (!res.ok) throw new Error('Outreach report not found');
      return await res.json();
    }
  },

  async createOutreachReport(data: Partial<OutreachReportItem>): Promise<OutreachReportItem> {
    const res = await fetchWithTimeout(`${getApiUrl()}/outreach-reports`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
      timeoutMs: 60000,
    });
    if (!res.ok) {
      throw new Error(await parseApiError(res, 'Failed to create outreach report'));
    }
    return await res.json();
  },

  async updateOutreachReport(id: string | number, data: Partial<OutreachReportItem>): Promise<OutreachReportItem> {
    const res = await fetchWithTimeout(`${getApiUrl()}/outreach-reports/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
      timeoutMs: 60000,
    });
    if (!res.ok) {
      throw new Error(await parseApiError(res, 'Failed to update outreach report'));
    }
    return await res.json();
  },

  async deleteOutreachReport(id: string | number): Promise<any> {
    const res = await fetch(`${getApiUrl()}/outreach-reports/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to delete outreach report');
    }
    return await res.json();
  },

  // Charity Projects
  async getProjects(status?: string): Promise<CharityProjectItem[]> {
    const query = status ? `?status=${status}` : '';
    try {
      return await apiFetch<CharityProjectItem[]>(`/projects${query}`);
    } catch (err) {
      console.warn('Could not fetch remote projects:', err);
      return [];
    }
  },
  async createProject(data: Partial<CharityProjectItem>): Promise<CharityProjectItem> {
    return apiFetch<CharityProjectItem>('/projects', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
  async updateProject(id: number, data: Partial<CharityProjectItem>): Promise<any> {
    return apiFetch(`/projects/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },
  async deleteProject(id: number): Promise<any> {
    return apiFetch(`/projects/${id}`, { method: 'DELETE' });
  },

  // Applications - Scholarships
  async getScholarships(status?: string): Promise<ScholarshipItem[]> {
    const query = status ? `?status=${status}` : '';
    try {
      return await apiFetch<ScholarshipItem[]>(`/applications/scholarships${query}`);
    } catch (err) {
      console.warn('Could not fetch remote scholarships:', err);
      return [];
    }
  },
  async createScholarship(data: Partial<ScholarshipItem>): Promise<ScholarshipItem> {
    const res = await apiFetch<ScholarshipItem>('/applications/scholarships', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    this.notifyFormCompletion({
      formType: 'scholarship',
      formTitle: 'Academic Scholarship Application',
      submitterName: data.applicantName || 'Scholarship Applicant',
      submitterEmail: data.email || '',
      submitterPhone: data.phone,
      country: data.country || 'Nigeria',
      details: {
        'Application ID': res.id,
        'Institution': data.institutionName,
        'Course of Study': data.courseOfStudy,
        'Current Level': data.currentLevel,
        'CGPA / Grade': data.cgpa,
        'Amount Requested': data.amountRequested,
        'Reason for Aid': data.reasonForAid,
        'Document URL': data.documentUrl,
        'State / District': data.stateOfOrigin,
      },
      submittedAt: res.createdAt || new Date().toISOString(),
    }).catch((e) => console.warn('Scholarship notification error:', e));
    return res;
  },
  async updateScholarshipStatus(id: number, status: string, reviewerNotes?: string): Promise<any> {
    return apiFetch(`/applications/scholarships/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, reviewerNotes }),
    });
  },

  // Applications - Skills
  async getSkills(status?: string, trade?: string): Promise<SkillAppItem[]> {
    const params = new URLSearchParams();
    if (status) params.append('status', status);
    if (trade) params.append('trade', trade);
    const query = params.toString() ? `?${params.toString()}` : '';
    try {
      return await apiFetch<SkillAppItem[]>(`/applications/skills${query}`);
    } catch (err) {
      console.warn('Could not fetch remote skills:', err);
      return [];
    }
  },
  async createSkill(data: Partial<SkillAppItem>): Promise<SkillAppItem> {
    const res = await apiFetch<SkillAppItem>('/applications/skills', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    this.notifyFormCompletion({
      formType: 'skills',
      formTitle: 'Vocational Skills Application',
      submitterName: data.applicantName || 'Skills Applicant',
      submitterEmail: data.email || '',
      submitterPhone: data.phone,
      country: data.country || 'Nigeria',
      details: {
        'Application ID': res.id,
        'Trade Selected': data.tradeSelected,
        'Education Level': data.educationLevel,
        'Employment Status': data.employmentStatus,
        'Statement of Purpose': data.statementOfPurpose,
        'Intake Batch': data.intakeBatch,
        'Address / Location': data.address,
        'Document URL': data.documentUrl,
      },
      submittedAt: res.createdAt || new Date().toISOString(),
    }).catch((e) => console.warn('Skills notification error:', e));
    return res;
  },
  async createSkillApp(data: Partial<SkillAppItem>): Promise<SkillAppItem> {
    return this.createSkill(data);
  },
  async updateSkillStatus(id: number, status: string, notes?: string): Promise<any> {
    return apiFetch(`/applications/skills/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, notes }),
    });
  },

  // Financials
  async getAccounts(): Promise<FinancialAccountItem[]> {
    return apiFetch<FinancialAccountItem[]>('/financials/accounts');
  },
  async createAccount(data: Partial<FinancialAccountItem>): Promise<FinancialAccountItem> {
    return apiFetch<FinancialAccountItem>('/financials/accounts', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
  async getTransactions(type?: string, accountId?: number): Promise<FinancialTxItem[]> {
    const params = new URLSearchParams();
    if (type) params.append('type', type);
    if (accountId) params.append('accountId', accountId.toString());
    const query = params.toString() ? `?${params.toString()}` : '';
    return apiFetch<FinancialTxItem[]>(`/financials/transactions${query}`);
  },
  async createTransaction(data: Partial<FinancialTxItem>): Promise<FinancialTxItem> {
    return apiFetch<FinancialTxItem>('/financials/transactions', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
  async getFinancialSummary(): Promise<FinancialSummary> {
    return apiFetch<FinancialSummary>('/financials/summary');
  },

  // Landing Donate Pop-up Settings
  async getPopupSettings(): Promise<PopupSettings> {
    try {
      return await apiFetch<PopupSettings>('/popup/settings');
    } catch {
      return {
        id: 1,
        isEnabled: false,
        delaySeconds: 5,
        headline: 'Active Campaign',
        subheadline: 'Support Ongoing Community Initiatives',
        ctaText: 'Donate Now',
        showOnMobile: true,
        selectedProjectIds: [],
        projects: [],
      };
    }
  },
  async updatePopupSettings(data: Partial<PopupSettings>): Promise<PopupSettings> {
    return apiFetch<PopupSettings>('/popup/settings', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  // Forms Controller & Visibility Settings
  async getFormSettings(): Promise<FormSettingItem[]> {
    try {
      const res = await fetch('/api/forms/settings', { cache: 'no-store' });
      if (res.ok) {
        return await res.json();
      }
    } catch (e) {
      console.warn('Failed to fetch form settings from /api/forms/settings:', e);
    }
    return [
      { id: 1, formKey: 'skills', formName: 'VOIE Vocational Skills Acquisition', isVisible: true, intakeStatus: 'open' },
      { id: 2, formKey: 'scholarship', formName: 'Academic Scholarship Aid', isVisible: true, intakeStatus: 'open' },
      { id: 3, formKey: 'volunteer', formName: 'Volunteer Sign-up & Network', isVisible: true, intakeStatus: 'open' },
      { id: 4, formKey: 'partner', formName: 'Strategic Partner Inquiries', isVisible: true, intakeStatus: 'open' },
      { id: 5, formKey: 'donation', formName: 'Direct Giving & Bank Channels', isVisible: true, intakeStatus: 'open' },
    ];
  },

  async updateFormSetting(formKey: string, updates: Partial<FormSettingItem>): Promise<FormSettingItem> {
    const res = await fetch('/api/forms/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ formKey, ...updates }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update form setting');
    return data.setting;
  },

  // Resilient File Upload (Direct signed Cloudinary with retries + progress, /api/upload fallback)
  async uploadFile(
    file: File,
    folder: string = 'vof_uploads',
    options?: { onProgress?: (pct: number) => void }
  ): Promise<string> {
    const onProgress = options?.onProgress;
    let uploadCandidate: File = file;

    const compressImage = (sourceFile: File, maxDim: number, quality: number): Promise<File> =>
      new Promise<File>((resolve) => {
        let settled = false;
        const finish = (result: File, objectUrl?: string) => {
          if (settled) return;
          settled = true;
          clearTimeout(guardTimer);
          if (objectUrl) URL.revokeObjectURL(objectUrl);
          resolve(result);
        };

        const objectUrl = URL.createObjectURL(sourceFile);
        const guardTimer = setTimeout(() => finish(sourceFile, objectUrl), 20000);
        const img = new window.Image();

        img.onload = () => {
          try {
            let { width, height } = img;
            if (width > maxDim || height > maxDim) {
              const ratio = Math.min(maxDim / width, maxDim / height);
              width = Math.max(1, Math.round(width * ratio));
              height = Math.max(1, Math.round(height * ratio));
            }
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              finish(sourceFile, objectUrl);
              return;
            }
            ctx.drawImage(img, 0, 0, width, height);
            const preserveAlpha = sourceFile.type === 'image/png' || sourceFile.type === 'image/webp';
            const targetMime = preserveAlpha ? 'image/webp' : 'image/jpeg';
            const targetExt = preserveAlpha ? '.webp' : '.jpg';
            canvas.toBlob(
              (blob) => {
                if (!blob || blob.size >= sourceFile.size) {
                  finish(sourceFile, objectUrl);
                  return;
                }
                const cleanName = sourceFile.name.replace(/\.[^/.]+$/, '') + targetExt;
                finish(new File([blob], cleanName, { type: blob.type || targetMime }), objectUrl);
              },
              targetMime,
              quality
            );
          } catch {
            finish(sourceFile, objectUrl);
          }
        };
        img.onerror = () => finish(sourceFile, objectUrl);
        img.src = objectUrl;
      });

    // Auto-compress raster images (> 200KB) client-side so uploads stay fast on slow connections
    if (typeof window !== 'undefined' && isCompressibleRasterImage(file) && file.size > 200 * 1024) {
      try {
        uploadCandidate = await compressImage(file, 1800, 0.80);
        if (uploadCandidate.size > 1.6 * 1024 * 1024) {
          uploadCandidate = await compressImage(uploadCandidate, 1400, 0.70);
        }
        if (uploadCandidate.size > 3.5 * 1024 * 1024) {
          uploadCandidate = await compressImage(uploadCandidate, 1200, 0.60);
        }
      } catch {
        uploadCandidate = file;
      }
    }

    // 1. Try direct-to-Cloudinary signed upload with retries + progress (bypasses 4.5MB serverless limits)
    let directError: string | null = null;
    if (typeof window !== 'undefined') {
      const resourceType = isImageFile(uploadCandidate) ? 'image' : 'raw';
      let cachedSignData: any = null;

      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          if (!cachedSignData) {
            const signRes = await fetchWithTimeout(`/api/upload?folder=${encodeURIComponent(folder)}`, {
              timeoutMs: 15000,
              cache: 'no-store',
            });
            if (!signRes.ok) {
              throw new Error(`Signature request failed (${signRes.status})`);
            }
            cachedSignData = await signRes.json();
          }

          if (!cachedSignData?.configured || !cachedSignData.cloudName || !cachedSignData.apiKey || !cachedSignData.signature) {
            break;
          }

          const cldForm = new FormData();
          cldForm.append('file', uploadCandidate);
          cldForm.append('api_key', cachedSignData.apiKey);
          cldForm.append('timestamp', String(cachedSignData.timestamp));
          cldForm.append('folder', cachedSignData.folder || folder);
          cldForm.append('signature', cachedSignData.signature);

          const cldRes = await postFormWithProgress(
            `https://api.cloudinary.com/v1_1/${cachedSignData.cloudName}/${resourceType}/upload`,
            cldForm,
            90000,
            onProgress
          );

          if (cldRes.ok) {
            const cldData = JSON.parse(cldRes.bodyText || '{}');
            if (cldData?.secure_url) {
              onProgress?.(100);
              return cldData.secure_url;
            }
          }

          let cldMsg = `Cloudinary error (${cldRes.status})`;
          try {
            const parsed = JSON.parse(cldRes.bodyText || '{}');
            if (parsed?.error?.message) cldMsg = parsed.error.message;
          } catch {}
          directError = cldMsg;

          // Only retry 5xx or signature/timestamp issues; refresh signature on retry
          if (cldRes.status >= 400 && cldRes.status < 500 && cldRes.status !== 408 && cldRes.status !== 429) {
            break;
          }
          cachedSignData = null;
        } catch (e: any) {
          directError = e?.message || 'Direct Cloudinary upload failed';
          cachedSignData = null;
        }

        if (attempt < 2) {
          onProgress?.(0);
          await waitMs(1000 * (attempt + 1));
        }
      }
    }

    // 2. Fallback to Next.js upload route /api/upload (only when under 4.4MB serverless limit)
    let serverError: string | null = null;
    if (uploadCandidate.size > 4.4 * 1024 * 1024) {
      throw new Error(
        directError
          ? `${directError}. File (${(uploadCandidate.size / (1024 * 1024)).toFixed(1)}MB) is also too large for fallback upload.`
          : 'File exceeds the 4.5MB fallback upload limit.'
      );
    }

    for (let attempt = 0; attempt < 2; attempt++) {
      const formData = new FormData();
      formData.append('file', uploadCandidate);
      formData.append('folder', folder);

      try {
        if (typeof window !== 'undefined') {
          const res = await postFormWithProgress('/api/upload', formData, 60000, onProgress);
          if (res.ok) {
            const data = JSON.parse(res.bodyText || '{}');
            if (data.url && !String(data.url).startsWith('blob:')) {
              onProgress?.(100);
              return data.url;
            }
          } else {
            let msg = `Upload failed (${res.status})`;
            try {
              const parsed = JSON.parse(res.bodyText || '{}');
              if (parsed?.error) msg = parsed.error;
            } catch {
              if (res.status === 413) {
                msg = 'File exceeds the 4.5MB upload limit. Please compress or use a smaller file.';
              } else if (res.status === 504) {
                msg = 'Upload timed out on the server due to slow connection. Please retry.';
              } else if (res.bodyText) {
                msg = `${msg}: ${res.bodyText.slice(0, 160)}`;
              }
            }
            serverError = msg;
            if (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429) {
              break;
            }
          }
        } else {
          const res = await fetchWithTimeout('/api/upload', {
            method: 'POST',
            body: formData,
            timeoutMs: 60000,
          });
          if (res.ok) {
            const data = await res.json();
            if (data.url && !String(data.url).startsWith('blob:')) return data.url;
          } else {
            serverError = await parseApiError(res, 'Upload failed');
          }
        }
      } catch (e: any) {
        console.warn('Next.js /api/upload network error:', e);
        serverError = e?.message || 'Upload network error';
      }

      if (attempt === 0) {
        onProgress?.(0);
        await waitMs(1200);
      }
    }

    // Only throw server/direct rejections immediately instead of creating massive Data URLs that break form submission
    if (serverError || directError) {
      throw new Error(serverError || directError || 'Upload failed');
    }

    // 3. Fallback only for small files when /api/upload is completely unreachable
    if (uploadCandidate.size > 900 * 1024) {
      throw new Error('Upload service unreachable and file is too large for inline fallback.');
    }

    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string' && reader.result.startsWith('data:')) {
          resolve(reader.result);
        } else {
          reject(new Error('Failed to encode uploaded file'));
        }
      };
      reader.onerror = () => {
        reject(new Error('Failed to read uploaded file'));
      };
      reader.readAsDataURL(uploadCandidate);
    });
  },

  // Form Completion Notification Service
  async notifyFormCompletion(payload: {
    formType: 'scholarship' | 'skills' | 'volunteer' | 'partner' | 'donation' | 'support';
    formTitle: string;
    submitterName: string;
    submitterEmail: string;
    submitterPhone?: string;
    country?: string;
    details: Record<string, any>;
    submittedAt?: string;
  }): Promise<any> {
    try {
      const res = await fetch('/api/notifications/form-completed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      return await res.json();
    } catch (err) {
      console.warn('Failed to send form completion notification:', err);
      return null;
    }
  },

  async submitSupportInquiry(data: {
    name: string;
    email: string;
    phone?: string;
    category: string;
    hub?: string;
    message: string;
  }): Promise<any> {
    // 1. Try dedicated /api/support endpoint first
    try {
      const res = await fetch('/api/support', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (res.ok) return await res.json();
    } catch (e) {
      console.warn('Direct /api/support failed, falling back to notification dispatch:', e);
    }

    // 2. Fallback to notification dispatch
    return this.notifyFormCompletion({
      formType: 'support',
      formTitle: 'General Support & Secretariat Inquiry',
      submitterName: data.name,
      submitterEmail: data.email,
      submitterPhone: data.phone,
      country: data.hub || 'Nigeria HQ',
      details: {
        'Category / Topic': data.category,
        'Regional Hub': data.hub,
        'Message': data.message,
      },
      submittedAt: new Date().toISOString(),
    });
  },

  // Dynamic Custom Forms & Submissions
  async getCustomForms(params?: { q?: string; status?: string }): Promise<CustomForm[]> {
    const query = new URLSearchParams();
    if (params?.q) query.append('q', params.q);
    if (params?.status && params.status !== 'all') query.append('status', params.status);
    const qStr = query.toString() ? `?${query.toString()}` : '';
    const res = await fetch(`/api/custom-forms${qStr}`);
    if (!res.ok) throw new Error('Failed to fetch forms');
    return res.json();
  },

  async getCustomForm(idOrSlug: string | number): Promise<CustomForm> {
    const res = await fetch(`/api/custom-forms/${idOrSlug}`);
    if (!res.ok) throw new Error('Form not found');
    return res.json();
  },

  async createCustomForm(data: Partial<CustomForm>): Promise<CustomForm> {
    const res = await fetch('/api/custom-forms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to create form');
    }
    return res.json();
  },

  async updateCustomForm(id: number, data: Partial<CustomForm>): Promise<CustomForm> {
    const res = await fetch(`/api/custom-forms/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to update form');
    }
    return res.json();
  },

  async deleteCustomForm(id: number): Promise<{ success: boolean; deletedId: number }> {
    const res = await fetch(`/api/custom-forms/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to delete form');
    }
    return res.json();
  },

  async getFormSubmissions(
    formId: number,
    params?: { status?: string; q?: string; limit?: number; offset?: number }
  ): Promise<{
    submissions: CustomFormSubmission[];
    totalCount: number;
    statusCounts: Record<string, number>;
  }> {
    const query = new URLSearchParams();
    if (params?.status) query.append('status', params.status);
    if (params?.q) query.append('q', params.q);
    if (params?.limit) query.append('limit', String(params.limit));
    if (params?.offset) query.append('offset', String(params.offset));
    const qStr = query.toString() ? `?${query.toString()}` : '';

    const res = await fetch(`/api/custom-forms/${formId}/submissions${qStr}`);
    if (!res.ok) throw new Error('Failed to fetch submissions');
    return res.json();
  },

  async updateSubmissionStatus(
    subId: number,
    status?: string,
    adminNotes?: string
  ): Promise<CustomFormSubmission> {
    const res = await fetch(`/api/custom-forms/submissions/${subId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, adminNotes }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to update submission');
    }
    return res.json();
  },

  async deleteSubmission(subId: number): Promise<{ success: boolean; deletedId: number }> {
    const res = await fetch(`/api/custom-forms/submissions/${subId}`, { method: 'DELETE' });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to delete submission');
    }
    return res.json();
  },

  async submitPublicForm(
    slug: string,
    payload: {
      data: Record<string, any>;
      files?: any[];
      respondentName?: string;
      respondentEmail?: string;
      respondentPhone?: string;
    }
  ): Promise<{ success: boolean; submissionId: number; referenceId: string; message: string; redirectUrl?: string }> {
    const res = await fetch(`/api/forms/${slug}/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to submit form');
    }
    return res.json();
  },

  async getAnalytics(range = '7d'): Promise<AnalyticsData> {
    const res = await fetch(`/api/admin/analytics?range=${range}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to fetch analytics data');
    }
    return res.json();
  },
};

export interface AnalyticsData {
  range: string;
  liveUsersCount: number;
  stats: {
    totalPageviews: number;
    uniqueVisitors: number;
    totalSessions: number;
    avgDuration: number;
    bounceRate: number;
  };
  timeseries: Array<{
    time_bucket: string;
    pageviews: number;
    visitors: number;
  }>;
  topPages: Array<{
    path: string;
    views: number;
    unique_visitors: number;
  }>;
  referrers: Array<{
    domain: string;
    views: number;
    visitors: number;
  }>;
  countries: Array<{
    country_code: string;
    country_name: string;
    visitors: number;
    pageviews: number;
  }>;
  cities: Array<{
    city: string;
    country_code: string;
    visitors: number;
  }>;
  devices: Array<{
    device: string;
    count: number;
  }>;
  browsers: Array<{
    browser: string;
    count: number;
  }>;
  operatingSystems: Array<{
    os: string;
    count: number;
  }>;
  recentVisitors: Array<{
    sessionId: string;
    visitorId: string;
    entryPath: string;
    exitPath: string;
    pageCount: number;
    durationSeconds: number;
    country: string;
    countryName: string;
    city: string;
    deviceType: string;
    os: string;
    browser: string;
    referrerDomain: string;
    firstSeen: string;
    lastSeen: string;
  }>;
}

