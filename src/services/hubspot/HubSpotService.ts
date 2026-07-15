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
        properties: ["firstname", "lastname", "phone", "mobilephone"],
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
          phone: result.properties.phone || result.properties.mobilephone
        };
      }
      return null;
    } catch (error) {
      logger.error('Error searching contact by phone', error);
      return null; // Return null instead of throwing to avoid crashing
    }
  }

  async createContact(firstName: string, phone: string): Promise<Contact> {
    const payload = {
      properties: {
        firstname: firstName,
        phone: phone,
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
      phone: data.properties.phone
    };
  }

  async getServiceCategories(): Promise<ServiceCategory[]> {
    try {
      logger.info('Fetching categories from DummyJSON API');
      const response = await fetch('https://dummyjson.com/products/categories');
      const data = await response.json();
      
      // DummyJSON returns array of objects {slug, name, url} or array of strings
      return data.slice(0, 10).map((cat: string | { slug: string, name: string }) => {
        const id = typeof cat === 'string' ? cat : cat.slug;
        const name = typeof cat === 'string' ? cat : cat.name;
        return {
          id: id,
          name: name.charAt(0).toUpperCase() + name.slice(1) // Capitalize
        };
      });
    } catch (error) {
      logger.error('Error fetching categories from DummyJSON', error);
      return [];
    }
  }

  async getProducts(category: string): Promise<Product[]> {
    try {
      logger.info(`Fetching products from DummyJSON API for category: ${category}`);
      const response = await fetch(`https://dummyjson.com/products/category/${category.toLowerCase()}`);
      const data = await response.json();
      
      if (data && data.products) {
        return data.products.map((p: { id: number, title: string }) => ({
          id: p.id.toString(),
          name: p.title,
          category: category
        }));
      }
      return [];
    } catch (error) {
      logger.error(`Error fetching DummyJSON products for category ${category}`, error);
      return [];
    }
  }

  async createTicket(params: TicketCreationParams): Promise<Ticket> {
    try {
      const payload = {
        properties: {
          subject: `Support Request: ${params.productName} - ${params.category}`,
          content: params.issueDescription,
          hs_pipeline: "0",
          hs_pipeline_stage: "1", // Open stage
          hs_ticket_priority: "HIGH",
          source: "WhatsApp"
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
}
