/**
 * Shared TypeScript interfaces for SupportPilot.
 * Keeping data shapes in one place ensures our dashboard, chat assistant,
 * knowledge base, and conversations inbox stay type-safe and consistent.
 */

export type ConversationStatus = "ai_resolved" | "escalated" | "active";

export type ChannelType = "Web Chat" | "Email" | "Slack";

export interface ConversationMessage {
  id: string;
  sender: "customer" | "ai" | "agent";
  authorName: string;
  content: string;
  timestamp: string;
  confidence?: number;
  sources?: string[];
}

export interface Conversation {
  id: string;
  customerName: string;
  customerEmail: string;
  company: string;
  avatarInitials: string;
  subject: string;
  preview: string;
  status: ConversationStatus;
  channel: ChannelType;
  responseTime: string;
  updatedAt: string;
  aiConfidence: number;
  tags: string[];
  messages: ConversationMessage[];
}

export type DocumentFileType = "PDF" | "Markdown" | "DOCX" | "TXT";

export type DocumentCategory =
  | "Billing"
  | "Onboarding"
  | "API & SDK"
  | "Security"
  | "Troubleshooting";

export interface KnowledgeDocument {
  id: string;
  title: string;
  fileName: string;
  fileType: DocumentFileType;
  category: DocumentCategory;
  size: string;
  chunks: number;
  status: "Indexed" | "Processing";
  updatedAt: string;
  summary: string;
}

export interface ExamplePrompt {
  id: string;
  label: string;
  category: string;
  message: string;
}

export interface OverviewMetric {
  id: "total" | "resolved" | "response_time" | "csat";
  title: string;
  value: string;
  change: string;
  trend: "up" | "down";
  description: string;
}

export interface AssistantConversation {
  id: string;
  title: string;
  updatedAt: string;
  messages: ConversationMessage[];
}
