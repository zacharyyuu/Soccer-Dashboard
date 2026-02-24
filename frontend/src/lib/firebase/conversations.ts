import {
  collection, doc, getDocs, getDoc, addDoc, updateDoc,
  query, where, orderBy, onSnapshot, Unsubscribe,
} from 'firebase/firestore';
import { getDb } from '../firebase';
import type {
  Conversation, ConversationCreate, ConversationDetail,
  Message, MessageCreate, FirestoreConversation, FirestoreMessage,
  ParticipantInfo,
} from './types';

const CONVERSATIONS = 'conversations';

export const conversationsService = {
  /** Get all conversations for the current user */
  async getConversations(userId: string): Promise<Conversation[]> {
    const q = query(
      collection(getDb(), CONVERSATIONS),
      where('participantIds', 'array-contains', userId),
      orderBy('updatedAt', 'desc'),
    );
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as Conversation));
  },

  /** Get a conversation with messages */
  async getConversation(conversationId: string): Promise<ConversationDetail> {
    const convDoc = await getDoc(doc(getDb(), CONVERSATIONS, conversationId));
    if (!convDoc.exists()) throw new Error('Conversation not found');

    const convData = convDoc.data() as FirestoreConversation;

    // Fetch messages
    const messagesSnap = await getDocs(
      query(
        collection(getDb(), CONVERSATIONS, conversationId, 'messages'),
        orderBy('createdAt', 'asc'),
      )
    );
    const messages = messagesSnap.docs.map(d => ({ id: d.id, ...d.data() } as Message));

    // Fetch participant info
    const participants: ParticipantInfo[] = [];
    for (const uid of convData.participantIds) {
      const userDoc = await getDoc(doc(getDb(), 'users', uid));
      if (userDoc.exists()) {
        const u = userDoc.data();
        participants.push({ userId: uid, name: u.name, role: u.role });
      }
    }

    return {
      id: convDoc.id,
      ...convData,
      messages,
      participants,
    };
  },

  /** Create a new conversation */
  async createConversation(data: ConversationCreate, currentUserId: string, currentUserName: string): Promise<Conversation> {
    const now = new Date().toISOString();

    // Ensure creator is a participant
    const participantIds = Array.from(new Set([currentUserId, ...data.participantIds]));

    const convData: FirestoreConversation = {
      title: data.title || null,
      participantIds,
      lastMessage: data.initialMessage ? {
        content: data.initialMessage,
        senderId: currentUserId,
        senderName: currentUserName,
        createdAt: now,
      } : null,
      createdAt: now,
      updatedAt: now,
    };

    const ref = await addDoc(collection(getDb(), CONVERSATIONS), convData);

    // Create initial message if provided
    if (data.initialMessage) {
      const msgData: FirestoreMessage = {
        senderId: currentUserId,
        senderName: currentUserName,
        content: data.initialMessage,
        eventRef: null,
        eventType: null,
        eventPlayer: null,
        eventMinute: null,
        matchId: null,
        matchInfo: null,
        clipId: null,
        clipTitle: null,
        createdAt: now,
      };
      await addDoc(collection(getDb(), CONVERSATIONS, ref.id, 'messages'), msgData);
    }

    return { id: ref.id, ...convData };
  },

  /** Send a message */
  async sendMessage(
    conversationId: string,
    data: MessageCreate,
    senderId: string,
    senderName: string,
  ): Promise<Message> {
    const now = new Date().toISOString();
    const msgData: FirestoreMessage = {
      senderId,
      senderName,
      content: data.content,
      eventRef: data.eventRef || null,
      eventType: data.eventType || null,
      eventPlayer: data.eventPlayer || null,
      eventMinute: data.eventMinute ?? null,
      matchId: data.matchId || null,
      matchInfo: null,
      clipId: data.clipId || null,
      clipTitle: data.clipTitle || null,
      createdAt: now,
    };

    const ref = await addDoc(collection(getDb(), CONVERSATIONS, conversationId, 'messages'), msgData);

    // Update conversation's last message
    await updateDoc(doc(getDb(), CONVERSATIONS, conversationId), {
      lastMessage: {
        content: data.content,
        senderId,
        senderName,
        createdAt: now,
      },
      updatedAt: now,
    });

    return { id: ref.id, ...msgData };
  },

  /** Update conversation title */
  async updateConversation(conversationId: string, data: { title?: string }): Promise<void> {
    await updateDoc(doc(getDb(), CONVERSATIONS, conversationId), data);
  },

  /** Add participants to a conversation */
  async addParticipants(conversationId: string, userIds: string[]): Promise<void> {
    const convDoc = await getDoc(doc(getDb(), CONVERSATIONS, conversationId));
    if (!convDoc.exists()) throw new Error('Conversation not found');
    const current = (convDoc.data() as FirestoreConversation).participantIds;
    const updated = Array.from(new Set([...current, ...userIds]));
    await updateDoc(doc(getDb(), CONVERSATIONS, conversationId), { participantIds: updated });
  },

  /** Real-time listener for messages in a conversation */
  onMessagesSnapshot(
    conversationId: string,
    callback: (messages: Message[]) => void,
  ): Unsubscribe {
    const q = query(
      collection(getDb(), CONVERSATIONS, conversationId, 'messages'),
      orderBy('createdAt', 'asc'),
    );
    return onSnapshot(q, snap => {
      const messages = snap.docs.map(d => ({ id: d.id, ...d.data() } as Message));
      callback(messages);
    });
  },

  /** Real-time listener for conversations list */
  onConversationsSnapshot(
    userId: string,
    callback: (conversations: Conversation[]) => void,
  ): Unsubscribe {
    const q = query(
      collection(getDb(), CONVERSATIONS),
      where('participantIds', 'array-contains', userId),
      orderBy('updatedAt', 'desc'),
    );
    return onSnapshot(q, snap => {
      const conversations = snap.docs.map(d => ({ id: d.id, ...d.data() } as Conversation));
      callback(conversations);
    });
  },

  /** Get all users available for chat */
  async getChatUsers(): Promise<ParticipantInfo[]> {
    const q = query(collection(getDb(), 'users'), where('status', '==', 'approved'));
    const snap = await getDocs(q);
    return snap.docs.map(d => {
      const data = d.data();
      return { userId: d.id, name: data.name, role: data.role };
    });
  },
};
