-- Database schema for CropConnect AI
-- Execute this file in your Supabase SQL Editor

-- 1. Crops Table
CREATE TABLE public.crops (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    name TEXT NOT NULL,
    farmer_id UUID REFERENCES auth.users(id),
    farmer_name TEXT NOT NULL,
    location TEXT NOT NULL,
    price NUMERIC NOT NULL,
    unit TEXT NOT NULL,
    quality TEXT NOT NULL,
    stock NUMERIC NOT NULL,
    image TEXT,
    rating NUMERIC DEFAULT 0
);

-- Enable Realtime for Crops
ALTER PUBLICATION supabase_realtime ADD TABLE crops;

-- 2. Orders Table
CREATE TABLE public.orders (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    crop_id UUID REFERENCES public.crops(id) ON DELETE SET NULL,
    crop_name TEXT NOT NULL,
    buyer_id UUID REFERENCES auth.users(id),
    buyer_name TEXT NOT NULL,
    farmer_id UUID REFERENCES auth.users(id),
    farmer_name TEXT,
    qty NUMERIC NOT NULL,
    amount NUMERIC NOT NULL,
    status TEXT NOT NULL DEFAULT 'Pending'
);

-- Enable Realtime for Orders
ALTER PUBLICATION supabase_realtime ADD TABLE orders;

-- 3. Messages Table
CREATE TABLE public.messages (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    sender_id UUID REFERENCES auth.users(id) NOT NULL,
    sender_name TEXT NOT NULL,
    receiver_id UUID REFERENCES auth.users(id) NOT NULL,
    text TEXT NOT NULL,
    read BOOLEAN DEFAULT false
);

-- Enable Realtime for Messages
ALTER PUBLICATION supabase_realtime ADD TABLE messages;

-- Setup Row Level Security (RLS) - For now, we will allow open access to get the app working quickly, 
-- but in production you should restrict this.
ALTER TABLE public.crops ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Enable read access for all users" ON public.crops FOR SELECT USING (true);
CREATE POLICY "Enable insert for authenticated users only" ON public.crops FOR INSERT WITH CHECK (true);
CREATE POLICY "Enable update for everyone" ON public.crops FOR UPDATE USING (true);
CREATE POLICY "Enable delete for everyone" ON public.crops FOR DELETE USING (true);

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Enable read access for all users" ON public.orders FOR SELECT USING (true);
CREATE POLICY "Enable insert for everyone" ON public.orders FOR INSERT WITH CHECK (true);
CREATE POLICY "Enable update for everyone" ON public.orders FOR UPDATE USING (true);

ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Enable read access for all users" ON public.messages FOR SELECT USING (true);
CREATE POLICY "Enable insert for everyone" ON public.messages FOR INSERT WITH CHECK (true);
CREATE POLICY "Enable update for everyone" ON public.messages FOR UPDATE USING (true);

-- 4. Blocked Users Table
CREATE TABLE public.blocked_users (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Enable Realtime for Blocked Users
ALTER PUBLICATION supabase_realtime ADD TABLE blocked_users;

ALTER TABLE public.blocked_users ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Enable read access for all users" ON public.blocked_users FOR SELECT USING (true);
CREATE POLICY "Enable insert for everyone" ON public.blocked_users FOR INSERT WITH CHECK (true);
CREATE POLICY "Enable delete for everyone" ON public.blocked_users FOR DELETE USING (true);

-- If your project already has public.orders without farmer_name, run once in the SQL Editor:
-- ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS farmer_name TEXT;
