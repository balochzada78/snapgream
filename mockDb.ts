import { User, Post, FriendRequest, Message, Comment } from '../types';

const STORAGE_KEYS = {
  USERS: 'snapgram_users',
  POSTS: 'snapgram_posts',
  REQUESTS: 'snapgram_requests',
  MESSAGES: 'snapgram_messages',
  CURRENT_USER: 'snapgram_current_user'
};

// Seed Data
const SEED_USERS: User[] = [
  { id: '1', username: 'alex_adventures', avatar: 'https://picsum.photos/id/1011/150/150', bio: 'Exploring the world 🌍', followers: 120, following: 45 },
  { id: '2', username: 'foodie_jane', avatar: 'https://picsum.photos/id/1025/150/150', bio: 'Coffee & Code ☕️', followers: 340, following: 200 },
  { id: '3', username: 'tech_guru', avatar: 'https://picsum.photos/id/1005/150/150', bio: 'Building the future 🚀', followers: 890, following: 12 },
];

const SEED_POSTS: Post[] = [
  {
    id: 'p1',
    userId: '1',
    username: 'alex_adventures',
    userAvatar: 'https://picsum.photos/id/1011/150/150',
    imageUrl: 'https://picsum.photos/id/103/800/800',
    caption: 'Morning hikes are the best! 🏔️ #nature #peace',
    likes: { '2': true, '3': true },
    comments: { 
      'c1': { id: 'c1', userId: '2', username: 'foodie_jane', text: 'Beautiful view!', timestamp: Date.now() - 10000 } 
    },
    views: 145,
    timestamp: Date.now() - 86400000
  },
  {
    id: 'p2',
    userId: '2',
    username: 'foodie_jane',
    userAvatar: 'https://picsum.photos/id/1025/150/150',
    imageUrl: 'https://picsum.photos/id/429/800/800',
    caption: 'Espresso yourself ☕️',
    likes: { '1': true },
    comments: {},
    views: 89,
    timestamp: Date.now() - 3600000
  }
];

// Helpers
const get = <T>(key: string, def: T): T => {
  const stored = localStorage.getItem(key);
  return stored ? JSON.parse(stored) : def;
};

const set = (key: string, value: any) => {
  localStorage.setItem(key, JSON.stringify(value));
};

export const db = {
  login: (username: string): User => {
    let users = get<User[]>(STORAGE_KEYS.USERS, SEED_USERS);
    let user = users.find(u => u.username.toLowerCase() === username.toLowerCase());
    
    if (!user) {
      user = {
        id: Date.now().toString(),
        username,
        avatar: `https://picsum.photos/seed/${username}/150/150`,
        bio: 'New to SnapGram 👋',
        followers: 0,
        following: 0
      };
      users.push(user);
      set(STORAGE_KEYS.USERS, users);
    }
    
    set(STORAGE_KEYS.CURRENT_USER, user);
    return user;
  },

  getCurrentUser: (): User | null => get<User | null>(STORAGE_KEYS.CURRENT_USER, null),
  
  logout: () => localStorage.removeItem(STORAGE_KEYS.CURRENT_USER),

  getFeed: (): Post[] => {
    const posts = get<Post[]>(STORAGE_KEYS.POSTS, SEED_POSTS);
    return posts.sort((a, b) => b.timestamp - a.timestamp);
  },

  getUserPosts: (userId: string): Post[] => {
    const posts = get<Post[]>(STORAGE_KEYS.POSTS, SEED_POSTS);
    return posts.filter(p => p.userId === userId).sort((a, b) => b.timestamp - a.timestamp);
  },

  createPost: (post: Omit<Post, 'id' | 'timestamp' | 'likes' | 'comments' | 'views'>) => {
    const posts = get<Post[]>(STORAGE_KEYS.POSTS, SEED_POSTS);
    const newPost: Post = {
      ...post,
      id: Date.now().toString(),
      timestamp: Date.now(),
      likes: {},
      comments: {},
      views: 0
    };
    posts.unshift(newPost);
    set(STORAGE_KEYS.POSTS, posts);
  },

  likePost: (postId: string, userId: string) => {
    const posts = get<Post[]>(STORAGE_KEYS.POSTS, SEED_POSTS);
    const post = posts.find(p => p.id === postId);
    if (post) {
      if (post.likes[userId]) {
        delete post.likes[userId];
      } else {
        post.likes[userId] = true;
      }
      set(STORAGE_KEYS.POSTS, posts);
    }
  },

  addComment: (postId: string, comment: Omit<Comment, 'id' | 'timestamp'>) => {
    const posts = get<Post[]>(STORAGE_KEYS.POSTS, SEED_POSTS);
    const post = posts.find(p => p.id === postId);
    if (post) {
      const commentId = Date.now().toString();
      post.comments[commentId] = { ...comment, id: commentId, timestamp: Date.now() };
      set(STORAGE_KEYS.POSTS, posts);
    }
  },
  
  deletePost: (postId: string) => {
    let posts = get<Post[]>(STORAGE_KEYS.POSTS, SEED_POSTS);
    posts = posts.filter(p => p.id !== postId);
    set(STORAGE_KEYS.POSTS, posts);
  },

  searchUsers: (query: string): User[] => {
    const users = get<User[]>(STORAGE_KEYS.USERS, SEED_USERS);
    if (!query) return [];
    return users.filter(u => u.username.toLowerCase().includes(query.toLowerCase()));
  },

  sendRequest: (fromUser: User, toUserId: string) => {
    const requests = get<FriendRequest[]>(STORAGE_KEYS.REQUESTS, []);
    if (requests.find(r => r.fromUserId === fromUser.id && r.toUserId === toUserId)) return;
    
    requests.push({
      id: Date.now().toString(),
      fromUserId: fromUser.id,
      fromUsername: fromUser.username,
      fromUserAvatar: fromUser.avatar,
      toUserId,
      status: 'pending',
      timestamp: Date.now()
    });
    set(STORAGE_KEYS.REQUESTS, requests);
  },

  getRequests: (userId: string): FriendRequest[] => {
    const requests = get<FriendRequest[]>(STORAGE_KEYS.REQUESTS, []);
    return requests.filter(r => r.toUserId === userId && r.status === 'pending');
  },

  acceptRequest: (requestId: string) => {
    const requests = get<FriendRequest[]>(STORAGE_KEYS.REQUESTS, []);
    const req = requests.find(r => r.id === requestId);
    if (req) {
      req.status = 'accepted';
      set(STORAGE_KEYS.REQUESTS, requests);
    }
  },

  getFriends: (userId: string): User[] => {
    // Simplification: A friend is anyone you have an accepted request with (either direction)
    const requests = get<FriendRequest[]>(STORAGE_KEYS.REQUESTS, []);
    const accepted = requests.filter(r => r.status === 'accepted' && (r.fromUserId === userId || r.toUserId === userId));
    const friendIds = accepted.map(r => r.fromUserId === userId ? r.toUserId : r.fromUserId);
    
    const users = get<User[]>(STORAGE_KEYS.USERS, SEED_USERS);
    return users.filter(u => friendIds.includes(u.id));
  },

  sendMessage: (msg: Omit<Message, 'id' | 'timestamp'>) => {
    const messages = get<Message[]>(STORAGE_KEYS.MESSAGES, []);
    messages.push({ ...msg, id: Date.now().toString(), timestamp: Date.now() });
    set(STORAGE_KEYS.MESSAGES, messages);
  },

  getMessages: (userId: string, friendId: string): Message[] => {
    const messages = get<Message[]>(STORAGE_KEYS.MESSAGES, []);
    return messages.filter(m => 
      (m.senderId === userId && m.receiverId === friendId) || 
      (m.senderId === friendId && m.receiverId === userId)
    ).sort((a, b) => a.timestamp - b.timestamp);
  }
};