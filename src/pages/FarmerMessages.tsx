import { useState, useEffect, useRef } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import { Send, Search, User, MessageSquare } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export default function FarmerMessages({ role = "farmer" }: { role?: "farmer" | "buyer" | "admin" }) {
  const [messages, setMessages] = useState<any[]>([]);
  const [inputText, setInputText] = useState("");
  const [contacts, setContacts] = useState<any[]>([]);
  const [selectedContact, setSelectedContact] = useState<any>(null);
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    const init = async () => {
      const { data: authData } = await supabase.auth.getUser();
      if (!authData.user) return;
      setUser(authData.user);

      // Fetch contacts based on orders
      // For farmer: get unique buyer_ids from orders
      // For buyer: get unique farmer_ids from orders
      const { data: orders } = await supabase
        .from('orders')
        .select('buyer_id, buyer_name, farmer_id')
        .or(`farmer_id.eq.${authData.user.id},buyer_id.eq.${authData.user.id}`);

      if (orders) {
        const contactMap = new Map();
        orders.forEach(o => {
          if (role === 'farmer' && o.buyer_id && o.buyer_id !== authData.user.id) {
            contactMap.set(o.buyer_id, { id: o.buyer_id, name: o.buyer_name || "Buyer" });
          } else if (role === 'buyer' && o.farmer_id && o.farmer_id !== authData.user.id) {
            // Use o.farmer_name if available, otherwise fallback
            contactMap.set(o.farmer_id, { id: o.farmer_id, name: (o as any).farmer_name || "Farmer" });
          }
        });
        const uniqueContacts = Array.from(contactMap.values());
        setContacts(uniqueContacts);
        if (uniqueContacts.length > 0 && !selectedContact) {
          setSelectedContact(uniqueContacts[0]);
        }
      }
      setLoading(false);
    };
    init();
  }, [role]);

  useEffect(() => {
    if (!selectedContact || !user) return;

    // Fetch messages for the selected contact
    const fetchMessages = async () => {
      const { data, error } = await supabase
        .from('messages')
        .select('*')
        .or(`and(sender_id.eq.${user.id},receiver_id.eq.${selectedContact.id}),and(sender_id.eq.${selectedContact.id},receiver_id.eq.${user.id})`)
        .order('created_at', { ascending: true });
        
      if (data && !error) {
        setMessages(data);
      }
    };
    fetchMessages();

    // Subscribe to real-time messages for this specific conversation
    const channel = supabase.channel(`chat-${selectedContact.id}`)
      .on('postgres_changes', { 
        event: 'INSERT', 
        schema: 'public', 
        table: 'messages',
        filter: `receiver_id=eq.${user.id}`
      }, (payload) => {
        // Only add if it's from the selected contact and not already in state
        if (payload.new.sender_id === selectedContact.id) {
          setMessages(prev => {
            if (prev.find(m => m.id === payload.new.id)) return prev;
            return [...prev, payload.new];
          });
        }
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [selectedContact, user]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || !selectedContact || !user) return;
    
    const textToSend = inputText;
    setInputText("");

    // Create an optimistic message with a temporary ID
    const tempId = `temp-${Date.now()}`;
    const optimisticMessage = {
      id: tempId,
      sender_id: user.id,
      sender_name: user.user_metadata?.name || (role === 'farmer' ? "Farmer" : "Buyer"),
      receiver_id: selectedContact.id,
      text: textToSend,
      read: false,
      created_at: new Date().toISOString(),
      is_optimistic: true
    };

    // Update UI immediately
    setMessages(prev => [...prev, optimisticMessage]);

    // Send to DB in background
    const { data, error } = await supabase
      .from('messages')
      .insert({
        sender_id: user.id,
        sender_name: optimisticMessage.sender_name,
        receiver_id: selectedContact.id,
        text: textToSend,
        read: false
      })
      .select()
      .single();
    
    if (data && !error) {
      // Replace optimistic message with real one from DB
      setMessages(prev => prev.map(m => m.id === tempId ? data : m));
    } else {
      // Handle error: remove optimistic message or show error
      toast.error("Message failed to send.");
      setMessages(prev => prev.filter(m => m.id !== tempId));
    }
  };

  return (
    <DashboardLayout role={role}>
      <div className="mb-6">
        <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-2">
          Messages
          <span className="flex h-3 w-3 relative">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
            <span className="relative inline-flex rounded-full h-3 w-3 bg-primary"></span>
          </span>
        </h1>
        <p className="text-muted-foreground">Chat with your {role === 'farmer' ? 'buyers' : 'farmers'} in real-time.</p>
      </div>

      <div className="bg-card border border-border rounded-xl h-[calc(100vh-220px)] flex overflow-hidden shadow-sm">
        {/* Sidebar */}
        <div className="w-1/3 border-r border-border flex flex-col hidden sm:flex">
          <div className="p-4 border-b border-border">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Search contacts..." className="pl-9 bg-muted/50 border-none h-10" />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto">
            {contacts.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground text-sm">
                <p>No contacts found.</p>
                <p className="text-[10px] mt-2">Contacts appear here when you have active orders.</p>
              </div>
            ) : (
              contacts.map(contact => (
                <div 
                  key={contact.id} 
                  onClick={() => setSelectedContact(contact)}
                  className={`p-4 border-b border-border flex items-center gap-3 cursor-pointer transition-colors ${
                    selectedContact?.id === contact.id ? 'bg-primary/5 border-r-2 border-r-primary' : 'hover:bg-muted/30'
                  }`}
                >
                  <div className="h-10 w-10 bg-primary/10 rounded-full flex items-center justify-center text-primary font-bold">
                    {contact.name.charAt(0)}
                  </div>
                  <div className="flex-1 overflow-hidden">
                    <h4 className="font-semibold text-sm truncate">{contact.name}</h4>
                    <p className="text-[10px] text-muted-foreground truncate">Click to view chat</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Chat Area */}
        <div className="flex-1 flex flex-col bg-muted/5">
          {selectedContact ? (
            <>
              <div className="p-4 border-b border-border bg-card flex items-center gap-3">
                <div className="h-10 w-10 bg-primary/10 rounded-full flex items-center justify-center text-primary font-bold">
                  {selectedContact.name.charAt(0)}
                </div>
                <div>
                  <h3 className="font-semibold text-sm">{selectedContact.name}</h3>
                  <p className="text-[10px] text-green-500 font-medium flex items-center gap-1">
                    <span className="h-1.5 w-1.5 bg-green-500 rounded-full animate-pulse"></span> Active Now
                  </p>
                </div>
              </div>

              <div className="flex-1 p-4 overflow-y-auto space-y-4">
                {messages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-muted-foreground text-sm space-y-2">
                    <MessageSquare className="h-8 w-8 opacity-20" />
                    <p>No messages yet.</p>
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isMe = msg.sender_id === user?.id;
                    const time = new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                    
                    return (
                      <div key={msg.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                        <div className={`max-w-[75%] rounded-2xl px-4 py-2 shadow-sm ${
                          isMe 
                            ? 'bg-primary text-primary-foreground rounded-tr-none' 
                            : 'bg-card border border-border text-card-foreground rounded-tl-none'
                        }`}>
                          <p className="text-sm leading-relaxed">{msg.text}</p>
                          <p className={`text-[9px] mt-1 opacity-70 ${isMe ? 'text-right' : ''}`}>{time}</p>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              <div className="p-4 bg-card border-t border-border">
                <form onSubmit={handleSend} className="flex items-center gap-2">
                  <Input 
                    placeholder="Type a message..." 
                    className="flex-1 bg-muted/50 border-none focus-visible:ring-1 focus-visible:ring-primary h-11"
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                  />
                  <Button 
                    type="submit" 
                    size="icon" 
                    className="bg-primary hover:bg-primary/90 rounded-full h-11 w-11 shrink-0 transition-transform active:scale-95" 
                    disabled={!inputText.trim()}
                  >
                    <Send className="h-4 w-4" />
                  </Button>
                </form>
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground p-8 text-center space-y-4">
              <div className="h-16 w-16 bg-muted rounded-full flex items-center justify-center">
                <User className="h-8 w-8 opacity-20" />
              </div>
              <div>
                <h3 className="font-semibold text-foreground">Select a conversation</h3>
                <p className="text-sm mt-1">Choose a contact from the list on the left to start chatting in real-time.</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}

