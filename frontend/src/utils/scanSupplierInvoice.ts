import axios from 'axios';
import { invoiceVisionAPI } from '../api';
import { mapVisionInvoice } from './visionInvoice';
import type { ClassifiedSupplierDocument } from './supplierDocumentParser';

export async function scanSupplierInvoice(file: File, onProgress: (message: string) => void): Promise<ClassifiedSupplierDocument> {
  if (!file.size) throw new Error('The selected document is empty.');
  if (file.size > 25 * 1024 * 1024) throw new Error('Choose a document no larger than 25 MB.');
  onProgress('Extracting invoice locally with Ollama. This may take several minutes...');
  try {
    const response = await invoiceVisionAPI.extract(file);
    if (response.data.document_type === 'outsourced_service') {
      if (!window.appConfig?.getBillingSettings) throw new Error('Billing settings are unavailable. Restart the application before scanning a sublet invoice.');
      const settings = await window.appConfig.getBillingSettings();
      return mapVisionInvoice(response.data, settings.subletMarkupPercent);
    }
    return mapVisionInvoice(response.data);
  } catch (error) {
    if (axios.isAxiosError(error) && typeof error.response?.data?.detail === 'string') {
      throw new Error(error.response.data.detail);
    }
    throw error;
  }
}
