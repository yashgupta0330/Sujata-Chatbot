import { Contact, Product, ServiceCategory, Ticket, TicketCreationParams } from '../types/crm';

export interface ICRMProvider {
  /**
   * Search for a contact by phone number
   * @param phone The phone number to search for (including country code)
   */
  searchContactByPhone(phone: string): Promise<Contact | null>;

  /**
   * Create a new contact
   * @param firstName The contact's first name
   * @param phone The contact's phone number
   * @param email The contact's email address
   * @param address The contact's address
   * @param pincode The contact's pincode
   */
  createContact(firstName: string, phone: string, email?: string, address?: string, pincode?: string): Promise<Contact>;

  /**
   * Update an existing contact
   */
  updateContact?(contactId: string, firstName?: string, email?: string, address?: string, pincode?: string): Promise<void>;

  /**
   * Get a list of top-level service categories
   */
  getServiceCategories(): Promise<ServiceCategory[]>;

  /**
   * Get a list of products under a specific category
   * @param category The category slug or ID
   */
  getProducts(category: string): Promise<Product[]>;

  /**
   * Get specific details about a product
   * @param productId The ID of the product
   */
  getProductDetails(productId: string): Promise<Product | null>;

  /**
   * Create a service ticket
   * @param params Parameters required to create the ticket
   */
  createTicket(params: TicketCreationParams): Promise<Ticket>;

  /**
   * Get the status of an existing ticket by its ID
   * @param ticketId The ID of the ticket
   */
  getTicketStatus(ticketId: string): Promise<Ticket | null>;

  /**
   * Log a message to a contact's conversation history
   * @param contactId The ID of the contact
   * @param role The role of the sender
   * @param message The message content
   */
  logMessage?(contactId: string, role: 'user' | 'bot', message: string): Promise<void>;
}
