import { ICRMProvider } from '../../interfaces/ICRMProvider';
import { Contact, Product, ServiceCategory, Ticket, TicketCreationParams } from '../../types/crm';
import { logger } from '../../utils/logger';

export class HubSpotService implements ICRMProvider {
  private readonly baseUrl = 'https://api.hubapi.com';
  private readonly accessToken: string;

  constructor() {
    this.accessToken = process.env.HUBSPOT_ACCESS_TOKEN || '';
    if (!this.accessToken) {
      logger.warn('HUBSPOT_ACCESS_TOKEN is not defined in the environment variables.');
    }
  }

  private async fetchApi(endpoint: string, options: RequestInit = {}) {
    const startTime = Date.now();
    try {
      const response = await fetch(`${this.baseUrl}${endpoint}`, {
        ...options,
        headers: {
          'Authorization': `Bearer ${this.accessToken}`,
          'Content-Type': 'application/json',
          ...(options.headers || {}),
        },
      });

      const data = await response.json().catch(() => null);
      
      logger.info('HubSpot API Call', {
        endpoint,
        method: options.method || 'GET',
        status: response.status,
        durationMs: Date.now() - startTime
      });

      if (!response.ok) {
        throw new Error(`HubSpot API Error: ${response.status} - ${JSON.stringify(data)}`);
      }

      return data;
    } catch (error) {
      logger.error(`Failed to call HubSpot API: ${endpoint}`, error);
      throw error;
    }
  }

  async searchContactByPhone(phone: string): Promise<Contact | null> {
    try {
      // Remove any non-numeric characters for broader matching, or assume exact match
      const formattedPhone = phone.replace(/\D/g, '');
      
      const payload = {
        filterGroups: [
          {
            filters: [
              {
                propertyName: "phone",
                operator: "EQ",
                value: formattedPhone
              }
            ]
          },
          {
            filters: [
              {
                propertyName: "mobilephone",
                operator: "EQ",
                value: formattedPhone
              }
            ]
          }
        ],
        properties: ["firstname", "lastname", "phone", "mobilephone", "email", "address", "zip"],
        limit: 1
      };

      const data = await this.fetchApi('/crm/v3/objects/contacts/search', {
        method: 'POST',
        body: JSON.stringify(payload)
      });

      if (data && data.results && data.results.length > 0) {
        const result = data.results[0];
        return {
          id: result.id,
          firstName: result.properties.firstname || 'Customer',
          phone: result.properties.phone || result.properties.mobilephone,
          email: result.properties.email,
          address: result.properties.address,
          pincode: result.properties.zip
        };
      }
      return null;
    } catch (error) {
      logger.error('Error searching contact by phone', error);
      return null; // Return null instead of throwing to avoid crashing
    }
  }

  async createContact(firstName: string, phone: string, email?: string, address?: string, pincode?: string): Promise<Contact> {
    const payload = {
      properties: {
        firstname: firstName,
        phone: phone,
        email: email || undefined,
        address: address || undefined,
        zip: pincode || undefined,
        hs_lead_status: "NEW"
      }
    };

    const data = await this.fetchApi('/crm/v3/objects/contacts', {
      method: 'POST',
      body: JSON.stringify(payload)
    });

    logger.info('Contact Created in HubSpot', { contactId: data.id, phone });

    return {
      id: data.id,
      firstName: data.properties.firstname,
      phone: data.properties.phone,
      email: data.properties.email,
      address: data.properties.address,
      pincode: data.properties.zip
    };
  }

  async updateContact(contactId: string, firstName?: string, email?: string, address?: string, pincode?: string): Promise<void> {
    const payload = {
      properties: {
        firstname: firstName || undefined,
        email: email || undefined,
        address: address || undefined,
        zip: pincode || undefined
      }
    };

    await this.fetchApi(`/crm/v3/objects/contacts/${contactId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload)
    });

    logger.info('Contact Updated in HubSpot', { contactId });
  }

  async getServiceCategories(): Promise<ServiceCategory[]> {
    // Categories are skipped when using HubSpot directly
    return [];
  }

  async getProducts(_category: string): Promise<Product[]> {
    try {
      logger.info(`Fetching products from HubSpot API`);
      const data = await this.fetchApi('/crm/v3/objects/products?properties=name,description,price');
      
      if (data && data.results) {
        return data.results.map((p: { id: string; properties: Record<string, string> }) => ({
          id: p.id,
          name: p.properties.name || `Product ${p.id}`,
          category: 'HubSpot',
          description: p.properties.description,
          price: p.properties.price
        }));
      }
      return [];
    } catch (error) {
      logger.error(`Error fetching HubSpot products`, error);
      return [];
    }
  }

  async getProductDetails(productId: string): Promise<Product | null> {
    try {
      logger.info(`Fetching product details for ${productId} from HubSpot API`);
      const data = await this.fetchApi(`/crm/v3/objects/products/${productId}?properties=name,description,price`);
      
      if (data && data.properties) {
        return {
          id: data.id,
          name: data.properties.name || `Product ${data.id}`,
          category: 'HubSpot',
          description: data.properties.description,
          price: data.properties.price
        };
      }
      return null;
    } catch (error) {
      logger.error(`Error fetching HubSpot product details`, error);
      return null;
    }
  }

  async createTicket(params: TicketCreationParams): Promise<Ticket> {
    try {
      const categoryPart = params.category && params.category !== 'HubSpot' ? ` - ${params.category}` : '';
      
      const subjectLine = params.brand ? `Support Request: ${params.brand} - ${params.category} - ${params.issue}` : `Support Request: ${params.productName || 'Unknown Product'}${categoryPart}`;
      
      const payload = {
        properties: {
          subject: subjectLine,
          content: params.issueDescription || `${params.brand} > ${params.category} > ${params.issue}`,
          hs_pipeline: "0",
          hs_pipeline_stage: "1", // Open stage
          hs_ticket_priority: "HIGH"
        }
      };

      // 1. Create the Ticket
      const ticketData = await this.fetchApi('/crm/v3/objects/tickets', {
        method: 'POST',
        body: JSON.stringify(payload)
      });

      const ticketId = ticketData.id;

      // 2. Associate the Ticket with the Contact
      if (params.contactId) {
        await this.fetchApi(`/crm/v3/objects/tickets/${ticketId}/associations/contacts/${params.contactId}/ticket_to_contact`, {
          method: 'PUT'
        }).catch(err => logger.error('Failed to associate ticket with contact', err));
      }

      logger.info('Ticket Created in HubSpot', { ticketId, contactId: params.contactId });

      return {
        id: ticketId,
        subject: ticketData.properties.subject,
        status: ticketData.properties.hs_pipeline_stage
      };
    } catch (error) {
      logger.error('Error creating ticket', error);
      throw error;
    }
  }

  private ticketPipelineStages: Record<string, string> | null = null;
  private ownerNamesCache: Record<string, string> = {};

  private async getPipelineStageName(stageId: string): Promise<string> {
    if (!this.ticketPipelineStages) {
      this.ticketPipelineStages = {};
      try {
        const data = await this.fetchApi('/crm/v3/pipelines/tickets');
        if (data && data.results) {
          data.results.forEach((pipeline: { stages: { id: string; label: string }[] }) => {
            pipeline.stages.forEach((stage: { id: string; label: string }) => {
              this.ticketPipelineStages![stage.id] = stage.label;
            });
          });
        }
      } catch (error) {
        logger.error('Error fetching pipeline stages', error);
      }
    }
    return this.ticketPipelineStages[stageId] || stageId; // Fallback to ID if label not found
  }

  private async getOwnerName(ownerId: string): Promise<string> {
    if (this.ownerNamesCache[ownerId]) {
      return this.ownerNamesCache[ownerId];
    }
    try {
      const data = await this.fetchApi(`/crm/v3/owners/${ownerId}`);
      if (data && data.firstName) {
        const name = `${data.firstName} ${data.lastName || ''}`.trim();
        this.ownerNamesCache[ownerId] = name;
        return name;
      }
    } catch (error) {
      logger.error(`Error fetching owner name for ${ownerId}`, error);
    }
    return '';
  }

  async getTicketStatus(ticketId: string): Promise<Ticket | null> {
    try {
      // Remove any # prefix if the user typed it
      const cleanTicketId = ticketId.replace(/^#/, '').trim();
      
      const data = await this.fetchApi(`/crm/v3/objects/tickets/${cleanTicketId}?properties=subject,hs_pipeline_stage,hubspot_owner_id`);
      
      if (!data || !data.properties) {
        return null;
      }

      // Map dynamic HubSpot stages to human-readable statuses
      let statusString = await this.getPipelineStageName(data.properties.hs_pipeline_stage);

      // Check if there is an assigned owner
      const ownerId = data.properties.hubspot_owner_id;
      if (ownerId && statusString.toLowerCase() === 'in progress') {
        const ownerName = await this.getOwnerName(ownerId);
        if (ownerName) {
          statusString = `${statusString} (Assigned to ${ownerName})`;
        }
      }

      return {
        id: data.id,
        subject: data.properties.subject || `Ticket #${data.id}`,
        status: statusString
      };
    } catch (error) {
      logger.error(`Error fetching ticket status for ${ticketId}`, error);
      return null;
    }
  }

  async logMessage(contactId: string, role: 'user' | 'bot', message: string): Promise<void> {
    try {
      const prefix = role === 'user' ? 'User' : 'Bot';
      
      const payload = {
        properties: {
          hs_note_body: `<b>WhatsApp Message (${prefix}):</b><br>${message}`,
          hs_timestamp: Date.now().toString()
        }
      };

      const noteData = await this.fetchApi('/crm/v3/objects/notes', {
        method: 'POST',
        body: JSON.stringify(payload)
      });

      if (noteData && noteData.id) {
        await this.fetchApi(`/crm/v3/objects/notes/${noteData.id}/associations/contacts/${contactId}/note_to_contact`, {
          method: 'PUT'
        });
        logger.info('Logged message to HubSpot Note', { contactId, role });
      }
    } catch (error) {
      logger.error('Failed to log message to HubSpot', error);
    }
  }
}

