import { 
  ref, 
  set, 
  push, 
  get, 
  child, 
  update, 
  onValue, 
  query, 
  limitToLast,
  orderByChild,
  equalTo,
  onDisconnect,
  increment,
  remove
} from "firebase/database";
import { 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword, 
  signOut, 
  updateProfile,
  onAuthStateChanged,
  deleteUser
} from "firebase/auth";
import { auth, database } from "./firebase";
import { User, Post, FriendRequest, Message, Notification, ChatSummary } from '../types';

const IMGBB_API_KEY = "37528705dd6dc2b5241e8109f1118bd0";

// Map Firebase User to App User
const mapUser = (u: any): User => ({
  id: u.id || u.uid,
  username: u.username,
  fullName: u.fullName || u.username,
  avatar: u.avatar || `https://ui-avatars.com/api/?name=${u.username}&background=random`,
  bio: u.bio || '',
  followers: u.followers || 0,
  following: u.following || 0,
  email: u.email,
  isOnline: u.isOnline || false,
  lastSeen: u.lastSeen || Date.now()
});

export const db = {
  // Auth
  auth: auth,
  
  signUp: async (email: string, pass: string, username: string): Promise<User> => {
    // Check if username exists
    const usersRef = ref(database, 'users');
    const snapshot = await get(usersRef);
    let usernameTaken = false;
    snapshot.forEach((child) => {
      if (child.val().username.toLowerCase() === username.toLowerCase()) {
        usernameTaken = true;
      }
    });

    if (usernameTaken) throw new Error("Username is already taken.");

    const cred = await createUserWithEmailAndPassword(auth, email, pass);
    const newUser: User = {
      id: cred.user.uid,
      username,
      fullName: username,
      email,
      avatar: `https://ui-avatars.com/api/?name=${username}&background=random`,
      bio: 'New to SnapGram 👋',
      followers: 0,
      following: 0
    };
    
    // Save to DB
    await set(ref(database, `users/${cred.user.uid}`), newUser);
    // Update Auth Profile
    await updateProfile(cred.user, { displayName: username, photoURL: newUser.avatar });
    
    return newUser;
  },

  signIn: async (identifier: string, pass: string): Promise<User> => {
    let email = identifier;
    
    // If not email, find email by username
    if (!identifier.includes('@')) {
      const usersRef = ref(database, 'users');
      const snapshot = await get(usersRef);
      let foundEmail = null;
      snapshot.forEach((child) => {
        const u = child.val();
        if (u.username.toLowerCase() === identifier.toLowerCase()) {
          foundEmail = u.email;
        }
      });
      
      if (!foundEmail) throw new Error("Username not found.");
      email = foundEmail;
    }

    const cred = await signInWithEmailAndPassword(auth, email, pass);
    return await db.getUser(cred.user.uid);
  },

  logout: async () => {
    const uid = auth.currentUser?.uid;
    if (uid) {
      // Set offline explicitly on logout
      await update(ref(database, `users/${uid}`), {
        isOnline: false,
        lastSeen: Date.now()
      });
    }
    await signOut(auth);
  },

  deleteAccount: async () => {
    const user = auth.currentUser;
    if (!user) return;
    
    const uid = user.uid;
    
    // Delete user data from DB
    await set(ref(database, `users/${uid}`), null);
    // Note: In a real app, you'd trigger a Cloud Function to clean up posts, likes, chats, etc.
    
    await deleteUser(user);
  },

  observeAuth: (callback: (user: User | null) => void) => {
    return onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        // Setup Presence System
        const userStatusRef = ref(database, `users/${firebaseUser.uid}`);
        const connectedRef = ref(database, '.info/connected');
        
        onValue(connectedRef, (snap) => {
          if (snap.val() === true) {
            onDisconnect(userStatusRef).update({
              isOnline: false,
              lastSeen: Date.now()
            });
            update(userStatusRef, {
              isOnline: true,
              lastSeen: Date.now()
            });
          }
        });

        let user = null;
        let attempts = 0;
        while (!user && attempts < 5) {
          try {
            user = await db.getUser(firebaseUser.uid);
          } catch (e) {
            attempts++;
            await new Promise(resolve => setTimeout(resolve, 500));
          }
        }
        callback(user); 
      } else {
        callback(null);
      }
    });
  },

  getUser: async (userId: string): Promise<User> => {
    const snapshot = await get(child(ref(database), `users/${userId}`));
    if (snapshot.exists()) {
      return mapUser(snapshot.val());
    }
    throw new Error("User not found");
  },

  updateUserProfile: async (userId: string, updates: { username: string, fullName: string, bio: string, avatar: string }) => {
    const userRef = ref(database, `users/${userId}`);
    await update(userRef, updates);
    if (auth.currentUser) {
      await updateProfile(auth.currentUser, { displayName: updates.username, photoURL: updates.avatar });
    }
  },

  searchUsers: async (searchTerm: string): Promise<User[]> => {
    if (!searchTerm) return [];
    const snapshot = await get(ref(database, 'users'));
    const users: User[] = [];
    snapshot.forEach((child) => {
      const u = child.val();
      if (u.username && (u.username.toLowerCase().includes(searchTerm.toLowerCase()) || 
          (u.fullName && u.fullName.toLowerCase().includes(searchTerm.toLowerCase())))) {
        users.push(mapUser(u));
      }
    });
    return users;
  },

  // Images
  uploadImage: async (file: Blob): Promise<string> => {
    const formData = new FormData();
    formData.append("image", file);
    const response = await fetch(`https://api.imgbb.com/1/upload?key=${IMGBB_API_KEY}`, { method: "POST", body: formData });
    const data = await response.json();
    if (data.success) return data.data.url;
    throw new Error(data.error?.message || "Image upload failed");
  },

  // Posts
  createPost: async (postData: { userId: string, username: string, userAvatar: string, imageBlob: Blob, caption: string }) => {
    const imageUrl = await db.uploadImage(postData.imageBlob);
    const newPostRef = push(ref(database, 'posts'));
    const newPost = {
      id: newPostRef.key,
      userId: postData.userId,
      username: postData.username,
      userAvatar: postData.userAvatar,
      imageUrl,
      caption: postData.caption,
      likes: {},
      comments: {},
      views: 0,
      timestamp: Date.now()
    };
    await set(newPostRef, newPost);
    
    // Update user post count (optional, handled by simple array length in UI usually)
  },

  getFeed: async (): Promise<Post[]> => {
    const q = query(ref(database, 'posts'), limitToLast(50));
    const snapshot = await get(q);
    const posts: Post[] = [];
    snapshot.forEach((child) => {
      const p = child.val();
      posts.unshift({
        ...p,
        id: child.key!,
        likes: p.likes || {},
        comments: p.comments || {}
      });
    });
    return posts.sort((a, b) => b.timestamp - a.timestamp);
  },

  getUserPosts: async (userId: string): Promise<Post[]> => {
    const snapshot = await get(ref(database, 'posts'));
    const posts: Post[] = [];
    snapshot.forEach((child) => {
      const p = child.val();
      if (p.userId === userId) {
        posts.unshift({
          ...p,
          id: child.key!,
          likes: p.likes || {},
          comments: p.comments || {}
        });
      }
    });
    return posts.sort((a, b) => b.timestamp - a.timestamp);
  },

  incrementView: async (postId: string) => {
    const postRef = ref(database, `posts/${postId}/views`);
    await set(postRef, increment(1));
  },

  likePost: async (postId: string, userId: string, isLiked: boolean, postOwnerId: string) => {
    const updates: any = {};
    if (isLiked) {
      updates[`posts/${postId}/likes/${userId}`] = null;
    } else {
      updates[`posts/${postId}/likes/${userId}`] = true;
      // Send Notification
      if (userId !== postOwnerId) {
        db.sendNotification(postOwnerId, {
          type: 'like',
          fromUserId: userId,
          postId: postId,
          read: false
        });
      }
    }
    await update(ref(database), updates);
  },

  addComment: async (postId: string, comment: { userId: string, username: string, text: string }, postOwnerId: string) => {
    const commentRef = push(ref(database, `posts/${postId}/comments`));
    await set(commentRef, {
      id: commentRef.key,
      ...comment,
      timestamp: Date.now()
    });
    
    if (comment.userId !== postOwnerId) {
      await db.sendNotification(postOwnerId, {
        type: 'comment',
        fromUserId: comment.userId,
        postId: postId,
        read: false
      });
    }
  },

  deletePost: async (postId: string) => {
    await set(ref(database, `posts/${postId}`), null);
  },

  // Notifications
  sendNotification: async (toUserId: string, data: Omit<Notification, 'id' | 'timestamp' | 'fromUsername' | 'fromUserAvatar'>) => {
    const sender = await db.getUser(data.fromUserId);
    const notifRef = push(ref(database, `notifications/${toUserId}`));
    await set(notifRef, {
      id: notifRef.key,
      ...data,
      fromUsername: sender.username,
      fromUserAvatar: sender.avatar,
      timestamp: Date.now()
    });
  },

  getNotifications: (userId: string, callback: (notifs: Notification[]) => void) => {
    const q = query(ref(database, `notifications/${userId}`), limitToLast(50));
    return onValue(q, (snapshot) => {
      const items: Notification[] = [];
      snapshot.forEach((child) => {
        items.unshift(child.val());
      });
      callback(items);
    });
  },

  markNotificationRead: async (userId: string, notificationId: string) => {
    await update(ref(database, `notifications/${userId}/${notificationId}`), { read: true });
  },

  // Connections
  sendRequest: async (fromUser: User, toUserId: string) => {
    const existing = await db.getRequests(toUserId);
    if (existing.find(r => r.fromUserId === fromUser.id)) return;

    const reqRef = push(ref(database, 'requests'));
    await set(reqRef, {
      id: reqRef.key,
      fromUserId: fromUser.id,
      fromUsername: fromUser.username,
      fromUserAvatar: fromUser.avatar,
      toUserId,
      status: 'pending',
      timestamp: Date.now()
    });

    await db.sendNotification(toUserId, {
      type: 'request',
      fromUserId: fromUser.id,
      read: false
    });
  },

  getRequests: async (userId: string): Promise<FriendRequest[]> => {
    const snapshot = await get(ref(database, 'requests'));
    const reqs: FriendRequest[] = [];
    snapshot.forEach((child) => {
      const r = child.val();
      if (r.toUserId === userId && r.status === 'pending') reqs.push(r);
    });
    return reqs;
  },

  getRequestStatus: async (currentUserId: string, targetUserId: string): Promise<'none' | 'pending' | 'accepted'> => {
    const snapshot = await get(ref(database, 'requests'));
    let status: 'none' | 'pending' | 'accepted' = 'none';
    
    snapshot.forEach((child) => {
      const r = child.val();
      // Check sent request
      if (r.fromUserId === currentUserId && r.toUserId === targetUserId) {
        status = r.status;
      }
      // Check received request
      if (r.fromUserId === targetUserId && r.toUserId === currentUserId && r.status === 'accepted') {
        status = 'accepted';
      }
    });
    return status;
  },

  acceptRequest: async (requestId: string) => {
    const reqSnapshot = await get(ref(database, `requests/${requestId}`));
    if (!reqSnapshot.exists()) return;
    const req = reqSnapshot.val();

    await update(ref(database, `requests/${requestId}`), { status: 'accepted' });
    
    // Increment followers/following counts
    await update(ref(database, `users/${req.fromUserId}`), { following: increment(1) });
    await update(ref(database, `users/${req.toUserId}`), { followers: increment(1) });

    await db.sendNotification(req.fromUserId, {
      type: 'follow',
      fromUserId: req.toUserId,
      read: false
    });
  },

  // Chat
  getChatId: (uid1: string, uid2: string) => [uid1, uid2].sort().join('_'),

  sendMessage: async (msg: { senderId: string, receiverId: string, text: string }) => {
    const chatId = db.getChatId(msg.senderId, msg.receiverId);
    const msgRef = push(ref(database, `chats/${chatId}/messages`));
    await set(msgRef, {
      id: msgRef.key,
      ...msg,
      read: false,
      timestamp: Date.now()
    });
  },

  subscribeToMessages: (userId: string, friendId: string, callback: (msgs: Message[]) => void) => {
    const chatId = db.getChatId(userId, friendId);
    const q = query(ref(database, `chats/${chatId}/messages`), limitToLast(50));
    
    return onValue(q, (snapshot) => {
      const msgs: Message[] = [];
      snapshot.forEach(child => {
        msgs.push(child.val());
      });
      
      // Mark unread messages from friend as read
      msgs.forEach(m => {
        if (m.senderId === friendId && !m.read) {
          update(ref(database, `chats/${chatId}/messages/${m.id}`), { read: true });
        }
      });

      callback(msgs);
    });
  },

  // Get list of chats for Chat Tab
  getChats: async (currentUserId: string): Promise<ChatSummary[]> => {
    // 1. Find all accepted requests (friends)
    const requestsSnap = await get(ref(database, 'requests'));
    const friendIds = new Set<string>();
    requestsSnap.forEach(child => {
      const r = child.val();
      if (r.status === 'accepted') {
        if (r.fromUserId === currentUserId) friendIds.add(r.toUserId);
        if (r.toUserId === currentUserId) friendIds.add(r.fromUserId);
      }
    });

    const chats: ChatSummary[] = [];
    
    for (const fid of friendIds) {
      const friend = await db.getUser(fid);
      const chatId = db.getChatId(currentUserId, fid);
      
      // Get last message
      const msgQuery = query(ref(database, `chats/${chatId}/messages`), limitToLast(1));
      const msgSnap = await get(msgQuery);
      let lastMessage: Message | null = null;
      msgSnap.forEach(c => lastMessage = c.val());
      
      // Count unread
      let unreadCount = 0;
      if (lastMessage) {
        const unreadQuery = query(ref(database, `chats/${chatId}/messages`)); // Optimization: In real app, use better index
        const allSnap = await get(unreadQuery);
        allSnap.forEach(c => {
          const m = c.val();
          if (m.receiverId === currentUserId && !m.read) unreadCount++;
        });
      }

      chats.push({ friendId: fid, friend, lastMessage, unreadCount });
    }

    // Sort by last message timestamp
    return chats.sort((a, b) => {
      const tA = a.lastMessage?.timestamp || 0;
      const tB = b.lastMessage?.timestamp || 0;
      return tB - tA;
    });
  }
};
