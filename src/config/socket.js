let ioInstance;

export function setIO(io) {
  ioInstance = io;
}

export function getIO() {
  return ioInstance;
}

export function emitToUsers(event, payload) {
  ioInstance?.to('authenticated-users').emit(event, payload);
}
