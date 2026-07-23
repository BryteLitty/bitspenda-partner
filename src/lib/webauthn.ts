// WebAuthn helper functions for proper serialization/deserialization

export function bufferToBase64url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '');
}

export function base64urlToBuffer(base64url: string): ArrayBuffer {
  let base64 = base64url.replace(/-/g, '+').replace(/_/g, '/');
  const padding = base64.length % 4;
  if (padding) {
    base64 += '='.repeat(4 - padding);
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export function prepareCredentialCreationOptions(
  options: PublicKeyCredentialCreationOptions
): PublicKeyCredentialCreationOptions {
  return {
    ...options,
    challenge: base64urlToBuffer(options.challenge as unknown as string),
    user: {
      ...options.user,
      id: base64urlToBuffer(options.user.id as unknown as string),
    },
    excludeCredentials: options.excludeCredentials?.map((cred) => ({
      ...cred,
      id: base64urlToBuffer(cred.id as unknown as string),
    })),
  };
}

export function prepareCredentialRequestOptions(
  options: PublicKeyCredentialRequestOptions
): PublicKeyCredentialRequestOptions {
  return {
    ...options,
    challenge: base64urlToBuffer(options.challenge as unknown as string),
    allowCredentials: options.allowCredentials?.map((cred) => ({
      ...cred,
      id: base64urlToBuffer(cred.id as unknown as string),
    })),
  };
}

export function serializeAttestationResponse(credential: PublicKeyCredential): object {
  const response = credential.response as AuthenticatorAttestationResponse;

  const serialized: {
    id: string;
    rawId: string;
    type: string;
    authenticatorAttachment?: string;
    response: {
      attestationObject: string;
      clientDataJSON: string;
      transports?: string[];
    };
    clientExtensionResults: AuthenticationExtensionsClientOutputs;
  } = {
    id: credential.id,
    rawId: bufferToBase64url(credential.rawId),
    type: credential.type,
    response: {
      attestationObject: bufferToBase64url(response.attestationObject),
      clientDataJSON: bufferToBase64url(response.clientDataJSON),
    },
    clientExtensionResults: credential.getClientExtensionResults(),
  };

  if (credential.authenticatorAttachment) {
    serialized.authenticatorAttachment = credential.authenticatorAttachment;
  }

  if (typeof response.getTransports === 'function') {
    serialized.response.transports = response.getTransports();
  }

  return serialized;
}

export function serializeAssertionResponse(credential: PublicKeyCredential): object {
  const response = credential.response as AuthenticatorAssertionResponse;

  const serialized: Record<string, unknown> = {
    id: credential.id,
    rawId: bufferToBase64url(credential.rawId),
    type: credential.type,
    response: {
      authenticatorData: bufferToBase64url(response.authenticatorData),
      clientDataJSON: bufferToBase64url(response.clientDataJSON),
      signature: bufferToBase64url(response.signature),
    },
    clientExtensionResults: credential.getClientExtensionResults(),
  };

  if (response.userHandle && response.userHandle.byteLength > 0) {
    (serialized.response as Record<string, unknown>).userHandle = bufferToBase64url(response.userHandle);
  }

  return serialized;
}
