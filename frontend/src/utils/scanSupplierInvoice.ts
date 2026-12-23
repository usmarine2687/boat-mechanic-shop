import axios from 'axios';
import { invoiceVisionAPI } from '../api';
import { mapVisionInvoice } from './visionInvoice';
import type { ClassifiedSupplierDocument } from './supplierDocumentParser';
import { removeScanActivity, startScanActivity, updateScanActivity } from './scanActivity';

export async function scanSupplierInvoice(file: File, onProgress: (message: string) => void): Promise<ClassifiedSupplierDocument> {
  if (!file.size) throw new Error('The selected document is empty.');
  if (file.size > 25 * 1024 * 1024) throw new Error('Choose a document no larger than 25 MB.');
  const message = 'Extracting invoice locally with Ollama. This may take several minutes...';
  const activityId = startScanActivity(file.name, message);
  try {
    onProgress(message);
    const response = await invoiceVisionAPI.extract(file);
    if (response.data.document_type === 'outsourced_service') {
      if (!window.appConfig?.getBillingSettings) throw new Error('Billing settings are unavailable. Restart the application before scanning a sublet invoice.');
      const settings = await window.appConfig.getBillingSettings();
      const result = mapVisionInvoice(response.data, settings.subletMarkupPercent);
      removeScanActivity(activityId);
      return result;
    }
    const result = mapVisionInvoice(response.data);
    removeScanActivity(activityId);
    return result;
  } catch (error) {
    if (axios.isAxiosError(error) && typeof error.response?.data?.detail === 'string') {
      const message = error.response.data.detail;
      updateScanActivity(activityId, file.name, message, true);
      throw new Error(message);
    }
    updateScanActivity(activityId, file.name, error instanceof Error ? error.message : String(error), true);
    throw error;
  }
}
