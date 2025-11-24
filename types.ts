export interface User {
  id: string;
  username: string;
  fullName?: string;
  avatar: string;
  bio: string;
  followers: number;
  following: number;
  email?: string;
  isOnline?: boolean;
  lastSeen?: number;
}

export interface Post {
  id: string;
  userId: string;
  username: string;
  userAvatar: string;
  imageUrl: string;
  caption: string;
  likes: Record<string, boolean>; // Changed to map for easier firebase handling
  comments: Record<string, Comment>;
  views: number;
  timestamp: number;
}

export interface Comment {
  id: string;
  userId: string;
  username: string;
  text: string;
  timestamp: number;
}

export interface FriendRequest {
  id: string;
  fromUserId: string;
  fromUsername: string;
  fromUserAvatar: string;
  toUserId: string;
  status: 'pending' | 'accepted' | 'rejected';
  timestamp: number;
}

export interface Message {
  id: string;
  senderId: string;
  receiverId: string;
  text: string;
  timestamp: number;
  read?: boolean;
}

export interface Notification {
  id: string;
  type: 'like' | 'comment' | 'request' | 'follow';
  fromUserId: string;
  fromUsername: string;
  fromUserAvatar: string;
  postId?: string;
  read: boolean;
  timestamp: number;
}

export type ViewState = 'LOGIN' | 'FEED' | 'SEARCH' | 'CREATE' | 'CHAT' | 'PROFILE' | 'USER_PROFILE' | 'NOTIFICATIONS';

export interface ChatSummary {
  friendId: string;
  friend: User;
  lastMessage: Message | null;
  unreadCount: number;
}