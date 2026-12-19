'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import api from '@/lib/api';
import { auth } from '@/lib/auth';
import { downloadReportFile, ReportFormat } from '@/lib/report-download';
import {
  Calendar,
  Check,
  ChevronDown,
  Download,
  FileSpreadsheet,
  FileText,
  Info,
  Search,
  Store,
  X,
} from 'lucide-react';

export interface ReportMetaConfig {
  type: string;
  title: string;
  description: string;
  supportsDateRange?: boolean;
  maxRowsLabel?: string;
}

interface RestaurantOption {
  id: string;
  name: string;
}

interface ReportDownloadPanelProps {
  role: 'admin' | 'owner' | 'agent' | 'customer';
  config: ReportMetaConfig;
}

function formatDateInput(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export default function ReportDownloadPanel({
  role,
  config,
}: ReportDownloadPanelProps) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [format, setFormat] = useState<ReportFormat>('xlsx');
  const [restaurantId, setRestaurantId] = useState('all');
  const [restaurants, setRestaurants] = useState<RestaurantOption[]>([]);
  const [loadingRestaurants, setLoadingRestaurants] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [restaurantSearch, setRestaurantSearch] = useState('');
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDropdownOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const allLabel =
    role === 'owner'
      ? `All My Restaurants (${restaurants.length})`
      : `All Platform Restaurants (${restaurants.length})`;

  const selectedRestaurantLabel =
    restaurantId === 'all'
      ? allLabel
      : restaurants.find((r) => r.id === restaurantId)?.name || allLabel;

  const filteredRestaurants = useMemo(() => {
    const q = restaurantSearch.trim().toLowerCase();
    if (!q) return restaurants;
    return restaurants.filter((r) => r.name.toLowerCase().includes(q));
  }, [restaurants, restaurantSearch]);

  const supportsRestaurantFilter =
    role === 'owner' ||
    (role === 'admin' && ['orders', 'analytics'].includes(config.type));

  useEffect(() => {
    if (!supportsRestaurantFilter) return;
    const currentUser = auth.getCurrentUser();
    if (!currentUser?.id) return;

    let cancelled = false;
    setLoadingRestaurants(true);
    const endpoint =
      role === 'owner'
        ? `/restaurants?ownerId=${currentUser.id}`
        : '/restaurants?limit=500';
    api
      .get(endpoint)
      .then((res) => {
        if (cancelled) return;
        const list = Array.isArray(res.data)
          ? res.data
          : res.data?.data || res.data?.items || [];
        setRestaurants(
          list.map((r: any) => ({
            id: r.id,
            name: r.name,
          })),
        );
      })
      .catch(() => {
        if (!cancelled) setRestaurants([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingRestaurants(false);
      });

    return () => {
      cancelled = true;
    };
  }, [role, supportsRestaurantFilter]);

  const applyPreset = (preset: 'today' | '7d' | '30d' | 'month' | 'all') => {
    const now = new Date();
    if (preset === 'all') {
      setFrom('');
      setTo('');
      return;
    }
    const end = formatDateInput(now);
    const start = new Date(now);
    if (preset === 'today') {
      setFrom(end);
      setTo(end);
      return;
    }
    if (preset === '7d') {
      start.setDate(now.getDate() - 6);
    } else if (preset === '30d') {
      start.setDate(now.getDate() - 29);
    } else if (preset === 'month') {
      start.setDate(1);
    }
    setFrom(formatDateInput(start));
    setTo(end);
  };

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadReportFile({
        type: config.type,
        format,
        from: from || undefined,
        to: to || undefined,
        restaurantId: supportsRestaurantFilter ? restaurantId : undefined,
      });
    } finally {
      setDownloading(false);
    }
  };

  const defaultMaxRows =
    role === 'admin'
      ? '10,000 rows'
      : role === 'customer'
        ? '1,000 rows'
        : '5,000 rows';

  return (
    <div className="max-w-3xl space-y-6">
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-orange-50 border border-orange-100 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5 text-orange-500" />
            </div>
            <div>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-orange-50 text-orange-600 uppercase tracking-wide mb-1.5">
                {role} Report
              </span>
              <h1 className="text-xl sm:text-2xl font-bold text-gray-900">{config.title}</h1>
              <p className="text-sm text-gray-500 mt-1">{config.description}</p>
            </div>
          </div>
        </div>

        <div className="mt-6 space-y-6">
          {/* Restaurant Filter (Owner: own restaurants only; Admin: all or single) */}
          {supportsRestaurantFilter && (
            <div ref={dropdownRef} className="relative">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                <span className="inline-flex items-center gap-1.5">
                  <Store className="w-4 h-4 text-orange-500" />
                  Select Restaurant
                </span>
              </label>

              <button
                type="button"
                disabled={loadingRestaurants}
                onClick={() => setDropdownOpen((prev) => !prev)}
                className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 bg-white border border-gray-200 rounded-xl text-sm text-gray-900 hover:border-gray-300 focus:outline-none focus:ring-2 focus:ring-orange-500 disabled:opacity-60 transition"
              >
                <span className="truncate text-left">
                  {loadingRestaurants ? 'Loading restaurants...' : selectedRestaurantLabel}
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-gray-400 shrink-0 transition-transform ${
                    dropdownOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {dropdownOpen && (
                <div className="absolute left-0 right-0 mt-1.5 bg-white border border-gray-200 rounded-xl shadow-lg shadow-black/5 z-20 overflow-hidden">
                  {/* Sticky Search Bar */}
                  <div className="p-2 border-b border-gray-100 bg-gray-50/70">
                    <div className="relative">
                      <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={restaurantSearch}
                        onChange={(e) => setRestaurantSearch(e.target.value)}
                        placeholder="Search restaurant..."
                        autoFocus
                        className="w-full pl-9 pr-8 py-1.5 bg-white border border-gray-200 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
                      />
                      {restaurantSearch && (
                        <button
                          type="button"
                          onClick={() => setRestaurantSearch('')}
                          aria-label="Clear search"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Bounded Scrollable List */}
                  <div className="max-h-60 overflow-y-auto py-1">
                    <button
                      type="button"
                      onClick={() => {
                        setRestaurantId('all');
                        setDropdownOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-3.5 py-2 text-sm text-left transition-colors ${
                        restaurantId === 'all'
                          ? 'bg-orange-50 text-orange-600 font-semibold'
                          : 'text-gray-700 hover:bg-gray-50'
                      }`}
                    >
                      <span className="truncate">{allLabel}</span>
                      {restaurantId === 'all' && (
                        <Check className="w-4 h-4 text-orange-500 shrink-0" />
                      )}
                    </button>

                    {filteredRestaurants.length === 0 ? (
                      <p className="px-3.5 py-4 text-xs text-gray-400 text-center">
                        No matching restaurants
                      </p>
                    ) : (
                      filteredRestaurants.map((r) => {
                        const isSelected = restaurantId === r.id;
                        return (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => {
                              setRestaurantId(r.id);
                              setDropdownOpen(false);
                            }}
                            className={`w-full flex items-center justify-between gap-2 px-3.5 py-2 text-sm text-left transition-colors ${
                              isSelected
                                ? 'bg-orange-50 text-orange-600 font-semibold'
                                : 'text-gray-700 hover:bg-gray-50'
                            }`}
                          >
                            <span className="truncate">{r.name}</span>
                            {isSelected && (
                              <Check className="w-4 h-4 text-orange-500 shrink-0" />
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Date Range Filter */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <label className="text-sm font-medium text-gray-700 inline-flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-orange-500" />
                Date Range
              </label>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'today', label: 'Today' },
                  { id: '7d', label: 'Last 7 Days' },
                  { id: '30d', label: 'Last 30 Days' },
                  { id: 'month', label: 'This Month' },
                  { id: 'all', label: 'All Dates' },
                ].map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset.id as any)}
                    className="px-2.5 py-1 text-xs font-medium rounded-lg border border-gray-200 text-gray-600 hover:bg-orange-50 hover:text-orange-600 hover:border-orange-200 transition-colors"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <span className="block text-xs text-gray-500 mb-1">From</span>
                <input
                  type="date"
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-white border border-gray-200 rounded-xl text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>
              <div>
                <span className="block text-xs text-gray-500 mb-1">To</span>
                <input
                  type="date"
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-white border border-gray-200 rounded-xl text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>
            </div>
          </div>

          {/* Format Selector */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Export Format
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setFormat('xlsx')}
                className={`flex items-center gap-3 p-3.5 rounded-xl border text-left transition-all ${
                  format === 'xlsx'
                    ? 'border-orange-500 bg-orange-50/70 ring-1 ring-orange-500'
                    : 'border-gray-200 hover:border-gray-300 bg-white'
                }`}
              >
                <span
                  className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                    format === 'xlsx'
                      ? 'bg-orange-500 text-white'
                      : 'bg-gray-100 text-gray-600'
                  }`}
                >
                  <FileSpreadsheet className="w-5 h-5" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-gray-900">
                    Excel Workbook (.xlsx)
                  </p>
                  <p className="text-xs text-gray-500">
                    Centered QuickBite logo, date range &amp; styled totals
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setFormat('csv')}
                className={`flex items-center gap-3 p-3.5 rounded-xl border text-left transition-all ${
                  format === 'csv'
                    ? 'border-orange-500 bg-orange-50/70 ring-1 ring-orange-500'
                    : 'border-gray-200 hover:border-gray-300 bg-white'
                }`}
              >
                <span
                  className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                    format === 'csv'
                      ? 'bg-orange-500 text-white'
                      : 'bg-gray-100 text-gray-600'
                  }`}
                >
                  <FileText className="w-5 h-5" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-gray-900">
                    CSV Spreadsheet (.csv)
                  </p>
                  <p className="text-xs text-gray-500">
                    Lightweight UTF-8 table for any spreadsheet tool
                  </p>
                </div>
              </button>
            </div>
          </div>

          {/* Info & Action */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-gray-100">
            <p className="text-xs text-gray-500 inline-flex items-center gap-1.5">
              <Info className="w-4 h-4 text-gray-400 shrink-0" />
              Role limit: up to {config.maxRowsLabel || defaultMaxRows}. Empty results will not download a file.
            </p>
            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-orange-500 hover:bg-orange-600 disabled:opacity-60 text-white text-sm font-semibold rounded-xl shadow-sm transition-colors"
            >
              <Download className="w-4 h-4" />
              {downloading ? 'Generating...' : `Download ${format.toUpperCase()}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
