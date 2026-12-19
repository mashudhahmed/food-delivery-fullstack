import api from './api';
import toast from 'react-hot-toast';

export type ReportFormat = 'xlsx' | 'csv';

export interface DownloadReportOptions {
  type: string;
  format: ReportFormat;
  from?: string;
  to?: string;
  restaurantId?: string;
  filenamePrefix?: string;
}

async function parseBlobErrorMessage(blob: Blob, fallback: string): Promise<string> {
  try {
    const text = await blob.text();
    if (!text) return fallback;
    try {
      const parsed = JSON.parse(text);
      return parsed?.message || fallback;
    } catch {
      return text;
    }
  } catch {
    return fallback;
  }
}

function triggerBrowserDownload(blob: Blob, filename: string) {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => window.URL.revokeObjectURL(url), 1000);
}

function extractFilenameFromHeaders(
  headers: Record<string, any> | undefined,
  fallback: string,
): string {
  const disposition = headers?.['content-disposition'] || headers?.['Content-Disposition'];
  if (typeof disposition === 'string') {
    const match = disposition.match(/filename="?([^";]+)"?/i);
    if (match?.[1]) return match[1];
  }
  return fallback;
}

export async function downloadReportFile({
  type,
  format,
  from,
  to,
  restaurantId,
  filenamePrefix,
}: DownloadReportOptions): Promise<boolean> {
  const params: Record<string, string> = { format };
  if (from) params.from = from;
  if (to) params.to = to;
  if (restaurantId && restaurantId !== 'all') params.restaurantId = restaurantId;

  try {
    const response = await api.get(`/reports/${type}`, {
      params,
      responseType: 'blob',
    });

    const blob: Blob = response.data;
    if (!blob || blob.size === 0) {
      toast.error('No data found for the selected filters.');
      return false;
    }

    const fallbackName = `${filenamePrefix || type}_${new Date().toISOString().slice(0, 10)}.${format}`;
    const filename = extractFilenameFromHeaders(response.headers, fallbackName);
    triggerBrowserDownload(blob, filename);
    toast.success(`Downloaded ${filename}`);
    return true;
  } catch (err: any) {
    const status = err?.response?.status;
    const data = err?.response?.data;

    if (data instanceof Blob) {
      const message = await parseBlobErrorMessage(
        data,
        status === 404
          ? 'No data found for the selected filters.'
          : 'Failed to download report.',
      );
      if (status === 404) {
        toast(message, { icon: 'ℹ️' });
      } else {
        toast.error(message);
      }
      return false;
    }

    toast.error(err?.response?.data?.message || 'Failed to download report.');
    return false;
  }
}

export async function downloadOrderReceiptPdf(orderId: string): Promise<boolean> {
  try {
    const response = await api.get(`/reports/orders/${orderId}/receipt`, {
      responseType: 'blob',
    });

    const blob: Blob = response.data;
    if (!blob || blob.size === 0) {
      toast.error('Receipt PDF could not be generated.');
      return false;
    }

    const shortId = orderId.slice(0, 8).toUpperCase();
    const filename = extractFilenameFromHeaders(
      response.headers,
      `QuickBite_Receipt_${shortId}.pdf`,
    );
    triggerBrowserDownload(blob, filename);
    toast.success('Order receipt downloaded');
    return true;
  } catch (err: any) {
    const data = err?.response?.data;
    if (data instanceof Blob) {
      const message = await parseBlobErrorMessage(data, 'Failed to download receipt PDF.');
      toast.error(message);
      return false;
    }
    toast.error(err?.response?.data?.message || 'Failed to download receipt PDF.');
    return false;
  }
}
