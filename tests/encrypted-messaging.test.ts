import { describe, it, expect, beforeEach } from "vitest"

type Message = {
  sender: string
  recipient: string
  content: string
  timestamp: number
  expired: boolean
}

type Receipt = {
  reader: string
  readAt: number
}

const ZERO_ADDRESS = "SP000000000000000000002Q6VF78"

const mockMessaging = {
  admin: "ST1ADMIN",
  messages: new Map<number, Message>(),
  receipts: new Map<number, Receipt>(),
  counter: 0,
  blockHeight: 1000,

  sendMessage(sender: string, recipient: string, content: string): { value?: number; error?: number } {
    if (recipient === ZERO_ADDRESS) return { error: 103 }
    this.counter++
    const message: Message = {
      sender,
      recipient,
      content,
      timestamp: this.blockHeight,
      expired: false
    }
    this.messages.set(this.counter, message)
    return { value: this.counter }
  },

  readMessage(caller: string, id: number): { value?: string; error?: number } {
    const msg = this.messages.get(id)
    if (!msg) return { error: 101 }
    if (msg.recipient !== caller) return { error: 102 }
    this.receipts.set(id, { reader: caller, readAt: this.blockHeight })
    return { value: msg.content }
  },

  expireMessage(caller: string, id: number): { value?: boolean; error?: number } {
    const msg = this.messages.get(id)
    if (!msg) return { error: 101 }
    if (msg.sender !== caller) return { error: 100 }
    msg.expired = true
    this.messages.set(id, msg)
    return { value: true }
  },

  getMetadata(id: number): { value?: Omit<Message, "content"> & { sender: string }; error?: number } {
    const msg = this.messages.get(id)
    if (!msg) return { error: 101 }
    return {
      value: {
        sender: msg.sender,
        recipient: msg.recipient,
        timestamp: msg.timestamp,
        expired: msg.expired
      }
    }
  },

  getReadReceipt(id: number): { value?: Receipt; error?: number } {
    const receipt = this.receipts.get(id)
    return receipt ? { value: receipt } : { error: 404 }
  },

  transferAdmin(caller: string, newAdmin: string): { value?: boolean; error?: number } {
    if (caller !== this.admin) return { error: 100 }
    if (newAdmin === ZERO_ADDRESS) return { error: 103 }
    this.admin = newAdmin
    return { value: true }
  }
}

describe("Encrypted Messaging Contract", () => {
  beforeEach(() => {
    mockMessaging.admin = "ST1ADMIN"
    mockMessaging.messages.clear()
    mockMessaging.receipts.clear()
    mockMessaging.counter = 0
  })

  it("should send a message", () => {
    const result = mockMessaging.sendMessage("ST1ALICE", "ST1BOB", "encrypted text")
    expect(result.value).toBe(1)
    expect(mockMessaging.messages.size).toBe(1)
  })

  it("should read a message", () => {
    const send = mockMessaging.sendMessage("ST1ALICE", "ST1BOB", "secret")
    expect(send.value).toBeDefined()
    const id = send.value!
    const read = mockMessaging.readMessage("ST1BOB", id)
    expect(read.value).toBe("secret")
  })

  it("should not allow reading by non-recipient", () => {
    const send = mockMessaging.sendMessage("ST1ALICE", "ST1BOB", "confidential")
    const id = send.value!
    const read = mockMessaging.readMessage("ST1CHARLIE", id)
    expect(read).toEqual({ error: 102 })
  })

  it("should expire a message by sender", () => {
    const send = mockMessaging.sendMessage("ST1ALICE", "ST1BOB", "expirable")
    const id = send.value!
    const expired = mockMessaging.expireMessage("ST1ALICE", id)
    expect(expired).toEqual({ value: true })
    expect(mockMessaging.messages.get(id)?.expired).toBe(true)
  })

  it("should not allow non-sender to expire", () => {
    const send = mockMessaging.sendMessage("ST1ALICE", "ST1BOB", "fail expire")
    const id = send.value!
    const result = mockMessaging.expireMessage("ST1BOB", id)
    expect(result).toEqual({ error: 100 })
  })

  it("should return message metadata", () => {
    const send = mockMessaging.sendMessage("ST1ALICE", "ST1BOB", "metadata")
    const id = send.value!
    const meta = mockMessaging.getMetadata(id)
    expect(meta.value).toBeDefined()
    expect(meta.value?.sender).toBe("ST1ALICE")
    expect(meta.value?.expired).toBe(false)
  })

  it("should handle admin transfer", () => {
    const result = mockMessaging.transferAdmin("ST1ADMIN", "ST1NEW")
    expect(result).toEqual({ value: true })
    expect(mockMessaging.admin).toBe("ST1NEW")
  })

  it("should reject zero address on send", () => {
    const result = mockMessaging.sendMessage("ST1ALICE", ZERO_ADDRESS, "invalid")
    expect(result).toEqual({ error: 103 })
  })
})
