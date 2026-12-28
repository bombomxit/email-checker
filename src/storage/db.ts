import Dexie,{type Table} from 'dexie';
import type {Account,GmailLabel,GmailMessage,GmailThread,SyncState} from '@/shared/types';
export class InboxDatabase extends Dexie { accounts!:Table<Account,string>; labels!:Table<GmailLabel,string>; messages!:Table<GmailMessage,string>; threads!:Table<GmailThread,string>; syncStates!:Table<SyncState,string>; constructor(){super('inboxpilot-local'); const stores={accounts:'id,email,status',labels:'id,[accountId+name],accountId',messages:'id,receivedAt,[accountId+receivedAt],[accountId+isRead],[accountId+threadId],accountId',threads:'id,lastMessageAt,[accountId+lastMessageAt],accountId',syncStates:'accountId'}; this.version(1).stores(stores); this.version(2).stores(stores);}}
export const db=new InboxDatabase();
