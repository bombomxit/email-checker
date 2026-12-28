export class GmailAdapterError extends Error { constructor(message:string,public readonly code='unknown'){super(message);this.name='GmailAdapterError';} }
