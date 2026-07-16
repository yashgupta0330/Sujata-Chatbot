export interface Contact {
  id: string;
  firstName: string;
  phone: string;
}

export interface ServiceCategory {
  id: string;
  name: string;
}

export interface Product {
  id: string;
  name: string;
  category: string;
  description?: string;
  price?: string;
}

export interface Ticket {
  id: string;
  subject: string;
  status: string;
}

export interface TicketCreationParams {
  contactId: string;
  category: string;
  productId: string;
  productName: string;
  issueDescription: string;
  source?: string;
}
