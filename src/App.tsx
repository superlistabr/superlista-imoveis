import React, { useState, useEffect, useRef } from 'react';
import { 
  Check,
  List,
  Plus, 
  Search, 
  Link as LinkIcon, 
  Trash2, 
  MapPin, 
  Bed, 
  Bath, 
  Maximize, 
  ExternalLink,
  Loader2,
  ChevronRight,
  ChevronLeft,
  Home,
  Building2,
  X,
  CheckCircle2,
  CheckCircle,
  Camera,
  AlertCircle,
  Car,
  DollarSign,
  FileText,
  Upload,
  ImagePlus,
  Share2,
  User,
  Award,
  Copy,
  Mail,
  MessageCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Routes, Route, useParams, Link, useLocation } from 'react-router-dom';
import { GoogleGenAI, Type } from "@google/genai";

// --- Types ---

interface Property {
  id?: number;
  neighborhood: string;
  city: string;
  state: string;
  price: string;
  condo_fee: string;
  tax: string;
  type: string;
  bedrooms: number;
  bathrooms: number;
  parking_spots: number;
  area: string;
  description: string;
  images: string[];
  url: string;
  source: string;
  operation_type: string;
  created_at?: string;
}

interface Broker {
  name: string;
  phone: string;
  creci: string;
  photo: string;
}

interface SharedList {
  id: string;
  client_name: string;
  properties: Property[];
  broker: Broker;
}

// --- Gemini Service ---

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

const extractPropertyData = async (html: string, url: string) => {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `Extract real estate property details from this HTML content. 
      URL: ${url}
      
      Return a JSON object with:
      - neighborhood (string, Bairro)
      - city (string, Cidade)
      - state (string, Estado - UF)
      - price (string, formatted as R$ X.XXX.XXX, Valor de Venda ou Aluguel)
      - condo_fee (string, Valor do Condomínio)
      - tax (string, Valor do IPTU)
      - type (string, e.g., "Apartamento", "Casa", "Terreno")
      - bedrooms (number, Quartos)
      - bathrooms (number, Banheiros)
      - parking_spots (number, Vagas de garagem)
      - area (string, e.g., "85m²", Metragem)
      - description (string, summary)
      - images (array of strings, URLs of ALL property photos. Look inside <script> tags, JSON blobs like __NEXT_DATA__, and data attributes. Real estate portals often store 20+ images in these places.)
      - source (string, name of the website like "Zap Imóveis", "Viva Real", etc.)
      - operation_type (string, "Venda" ou "Aluguel")

      HTML Content (truncated if necessary):
      ${html.substring(0, 200000)}`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            neighborhood: { type: Type.STRING },
            city: { type: Type.STRING },
            state: { type: Type.STRING },
            price: { type: Type.STRING },
            condo_fee: { type: Type.STRING },
            tax: { type: Type.STRING },
            type: { type: Type.STRING },
            bedrooms: { type: Type.NUMBER },
            bathrooms: { type: Type.NUMBER },
            parking_spots: { type: Type.NUMBER },
            area: { type: Type.STRING },
            description: { type: Type.STRING },
            images: { type: Type.ARRAY, items: { type: Type.STRING } },
            source: { type: Type.STRING },
            operation_type: { type: Type.STRING },
          },
          required: ["neighborhood", "city", "state", "price", "condo_fee", "tax", "type", "bedrooms", "bathrooms", "parking_spots", "area", "description", "images", "source", "operation_type"]
        }
      }
    });

    const text = response.text;
    if (!text) throw new Error("A IA não retornou dados válidos.");
    return JSON.parse(text);
  } catch (err: any) {
    console.error("Gemini Extraction Error:", err);
    throw new Error("Erro ao processar dados com IA. Verifique se o link é válido ou tente novamente.");
  }
};

// --- Components ---

const PropertyCard = ({ property, onDelete, onSelect, isSelected, showSelection = false, hideDelete = false }: { 
  property: Property; 
  onDelete?: (id: number) => void;
  onSelect?: (id: number) => void;
  isSelected?: boolean;
  showSelection?: boolean;
  hideDelete?: boolean;
}) => {
  const [currentImageIndex, setCurrentImageIndex] = useState(0);

  const nextImage = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setCurrentImageIndex((prev) => (prev + 1) % property.images.length);
  };

  const prevImage = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setCurrentImageIndex((prev) => (prev - 1 + property.images.length) % property.images.length);
  };

  return (
    <motion.div 
      layout
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      className={`group relative bg-white rounded-2xl overflow-hidden border transition-all duration-300 ${isSelected ? 'border-emerald-500 ring-2 ring-emerald-500/20' : 'border-zinc-200 card-shadow hover:border-emerald-500/50'}`}
      onClick={() => showSelection && onSelect?.(property.id!)}
    >
      {showSelection && (
        <div className="absolute top-3 left-3 z-30">
          <div className={`w-6 h-6 rounded-full border-2 flex items-center justify-center transition-all ${isSelected ? 'bg-emerald-500 border-emerald-500 text-white' : 'bg-white/50 backdrop-blur-md border-white'}`}>
            {isSelected && <Check size={14} strokeWidth={4} />}
          </div>
        </div>
      )}

      <div className="relative aspect-[16/10] overflow-hidden bg-zinc-100">
        <AnimatePresence mode="wait">
          <motion.img 
            key={currentImageIndex}
            src={property.images[currentImageIndex] || "https://picsum.photos/seed/house/800/600"} 
            alt={`${property.neighborhood} - Foto ${currentImageIndex + 1}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="w-full h-full object-cover"
            referrerPolicy="no-referrer"
          />
        </AnimatePresence>

        {/* Carousel Controls */}
        {property.images.length > 1 && (
          <>
            <div className="absolute top-3 left-1/2 -translate-x-1/2 bg-black/40 backdrop-blur-md text-white px-2 py-0.5 rounded-full text-[10px] font-bold z-10">
              {currentImageIndex + 1} / {property.images.length}
            </div>
            <button 
              onClick={prevImage}
              className="absolute left-2 top-1/2 -translate-y-1/2 p-1.5 bg-white/80 backdrop-blur-sm text-zinc-900 rounded-full opacity-0 group-hover:opacity-100 transition-opacity hover:bg-white shadow-sm"
            >
              <ChevronLeft size={16} />
            </button>
            <button 
              onClick={nextImage}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 bg-white/80 backdrop-blur-sm text-zinc-900 rounded-full opacity-0 group-hover:opacity-100 transition-opacity hover:bg-white shadow-sm"
            >
              <ChevronRight size={16} />
            </button>
          </>
        )}

        {!showSelection && (
          <div className="absolute top-3 left-3 bg-emerald-500 text-white px-3 py-1 rounded-full text-xs font-semibold shadow-lg">
            {property.type}
          </div>
        )}
        
        <div className="absolute top-3 right-3 bg-white/90 backdrop-blur-sm text-zinc-900 px-3 py-1 rounded-full text-xs font-bold shadow-sm">
          {property.source}
        </div>
        
        {!showSelection && (
          <div className="absolute bottom-3 right-3 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
            <button 
              onClick={(e) => { 
                e.stopPropagation(); 
                const message = `Olá! Veja este imóvel que encontrei na SuperLista: ${property.url !== 'Manual' ? property.url : `${property.neighborhood}, ${property.city}`}`;
                window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank');
              }}
              className="p-2 bg-white/90 backdrop-blur-sm text-[#25D366] rounded-full hover:bg-green-50 shadow-sm"
              title="Compartilhar no WhatsApp"
            >
              <Share2 size={16} />
            </button>
            {!hideDelete && property.id && onDelete && (
              <button 
                onClick={(e) => { e.stopPropagation(); onDelete(property.id!); }}
                className="p-2 bg-white/90 backdrop-blur-sm text-red-500 rounded-full hover:bg-red-50 shadow-sm"
                title="Excluir"
              >
                <Trash2 size={16} />
              </button>
            )}
          </div>
        )}
      </div>
      
      <div className="p-5">
        <div className="flex justify-between items-start mb-1">
          <h3 className="font-bold text-lg text-zinc-900 line-clamp-1 flex-1 mr-2">
            {property.neighborhood}, {property.city}
          </h3>
          <span className="text-emerald-600 font-black whitespace-nowrap">{property.price}</span>
        </div>
        
        <div className="flex items-center text-zinc-500 text-xs mb-3 font-medium">
          <MapPin size={12} className="mr-1 shrink-0" />
          <span>{property.neighborhood} • {property.city} - {property.state}</span>
        </div>

        <div className="flex gap-3 mb-4 text-[10px] font-bold uppercase tracking-wider">
          <div className="flex items-center gap-1 text-zinc-500 bg-zinc-50 px-2 py-1 rounded-md border border-zinc-100">
            <DollarSign size={10} className="text-emerald-500" />
            Condo: {property.condo_fee}
          </div>
          <div className="flex items-center gap-1 text-zinc-500 bg-zinc-50 px-2 py-1 rounded-md border border-zinc-100">
            <FileText size={10} className="text-emerald-500" />
            IPTU: {property.tax}
          </div>
        </div>
        
        <div className="grid grid-cols-4 gap-1 py-3 border-y border-zinc-100 mb-4">
          <div className="flex flex-col items-center justify-center">
            <div className="flex items-center text-zinc-900 font-bold text-sm">
              <Bed size={12} className="mr-1 text-emerald-500" />
              {property.bedrooms}
            </div>
            <span className="text-[8px] uppercase tracking-wider text-zinc-400 font-black">Quartos</span>
          </div>
          <div className="flex flex-col items-center justify-center border-x border-zinc-100">
            <div className="flex items-center text-zinc-900 font-bold text-sm">
              <Bath size={12} className="mr-1 text-emerald-500" />
              {property.bathrooms}
            </div>
            <span className="text-[8px] uppercase tracking-wider text-zinc-400 font-black">Banh.</span>
          </div>
          <div className="flex flex-col items-center justify-center border-r border-zinc-100">
            <div className="flex items-center text-zinc-900 font-bold text-sm">
              <Car size={12} className="mr-1 text-emerald-500" />
              {property.parking_spots}
            </div>
            <span className="text-[8px] uppercase tracking-wider text-zinc-400 font-black">Vagas</span>
          </div>
          <div className="flex flex-col items-center justify-center">
            <div className="flex items-center text-zinc-900 font-bold text-sm">
              <Maximize size={12} className="mr-1 text-emerald-500" />
              {property.area}
            </div>
            <span className="text-[8px] uppercase tracking-wider text-zinc-400 font-black">Área</span>
          </div>
        </div>

        <a 
          href={property.url} 
          target="_blank" 
          rel="noopener noreferrer"
          className="w-full flex items-center justify-center gap-2 py-2.5 bg-zinc-900 text-white rounded-xl text-sm font-bold hover:bg-zinc-800 transition-colors"
        >
          Ver no {property.source} <ExternalLink size={14} />
        </a>
      </div>
    </motion.div>
  );
};

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Dashboard />} />
      <Route path="/shared/:id" element={<SharedPage />} />
    </Routes>
  );
}

function Dashboard() {
  const [properties, setProperties] = useState<Property[]>([]);
  const [broker, setBroker] = useState<Broker | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [importUrls, setImportUrls] = useState<string[]>([""]);
  const [importResults, setImportResults] = useState<ImportResult[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [addMode, setAddMode] = useState<'import' | 'manual'>('import');
  
  // Selection & Sharing State
  const [activeTab, setActiveTab] = useState<'properties' | 'lists'>('properties');
  const [sharedLists, setSharedLists] = useState<any[]>([]);
  const [editingListId, setEditingListId] = useState<string | null>(null);
  const [isSelecting, setIsSelecting] = useState(false);
  const [selectedProperties, setSelectedProperties] = useState<number[]>([]);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showBrokerModal, setShowBrokerModal] = useState(false);
  const [clientName, setClientName] = useState("");
  const [isCreatingList, setIsCreatingList] = useState(false);
  const [sharedLink, setSharedLink] = useState<string | null>(null);

  const [brokerData, setBrokerData] = useState<Broker>({
    name: "",
    phone: "",
    creci: "",
    photo: ""
  });

  useEffect(() => {
    if (broker) {
      setBrokerData(broker);
    }
  }, [broker]);

  const handleBrokerSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const res = await fetch('/api/broker', {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(brokerData)
      });
      if (res.ok) {
        await fetchBroker();
        setShowBrokerModal(false);
      }
    } catch (err) {
      console.error("Failed to save broker", err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleBrokerPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setBrokerData(prev => ({ ...prev, photo: reader.result as string }));
      };
      reader.readAsDataURL(file);
    }
  };

  const [manualData, setManualData] = useState<Property>({
    neighborhood: "",
    city: "",
    state: "",
    price: "",
    condo_fee: "",
    tax: "",
    type: "Apartamento",
    bedrooms: 0,
    bathrooms: 0,
    parking_spots: 0,
    area: "",
    description: "",
    images: [],
    url: "Manual",
    source: "Manual",
    operation_type: "Venda"
  });

  interface ImportResult {
    url: string;
    status: 'pending' | 'loading' | 'success' | 'error';
    data?: Property;
    error?: string;
  }

  const [brokerId, setBrokerId] = useState<string>(() => {
    const saved = localStorage.getItem('superlista_broker_id');
    if (saved) return saved;
    const newId = 'broker_' + Math.random().toString(36).substring(2, 11);
    localStorage.setItem('superlista_broker_id', newId);
    return newId;
  });

  const getHeaders = (extra: Record<string, string> = {}) => ({
    'Content-Type': 'application/json',
    'x-broker-id': brokerId,
    ...extra
  });

  const handleLogout = () => {
    localStorage.removeItem('superlista_broker_id');
    window.location.reload();
  };

  useEffect(() => {
    fetchProperties();
    fetchBroker();
    fetchSharedLists();
  }, [brokerId]);

  const fetchSharedLists = async () => {
    try {
      const res = await fetch('/api/shared-lists', { headers: getHeaders() });
      if (res.ok) {
        const data = await res.json();
        setSharedLists(data);
      }
    } catch (err) {
      console.error("Failed to fetch shared lists", err);
    }
  };

  const fetchProperties = async () => {
    try {
      const res = await fetch('/api/properties', { headers: getHeaders() });
      const data = await res.json();
      setProperties(data);
    } catch (err) {
      console.error("Failed to fetch properties", err);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchBroker = async () => {
    try {
      const res = await fetch('/api/broker', { headers: getHeaders() });
      if (res.ok) {
        const data = await res.json();
        setBrokerData(data);
      }
    } catch (err) {
      console.error("Failed to fetch broker", err);
    }
  };

  const toggleSelection = (id: number) => {
    setSelectedProperties(prev => 
      prev.includes(id) ? prev.filter(p => p !== id) : [...prev, id]
    );
  };

  const handleCreateSharedList = async () => {
    if (!clientName || selectedProperties.length === 0) return;
    
    setIsCreatingList(true);
    try {
      const url = editingListId ? `/api/shared-lists/${editingListId}` : '/api/shared-lists';
      const method = editingListId ? 'PUT' : 'POST';
      
      const res = await fetch(url, {
        method,
        headers: getHeaders(),
        body: JSON.stringify({
          client_name: clientName,
          property_ids: selectedProperties
        })
      });
      
      if (res.ok) {
        if (editingListId) {
          alert("Lista atualizada com sucesso!");
          setShowShareModal(false);
          setEditingListId(null);
          setIsSelecting(false);
          setSelectedProperties([]);
          setClientName("");
          fetchSharedLists();
        } else {
          const data = await res.json();
          const link = `${window.location.origin}/shared/${data.id}`;
          setSharedLink(link);
          fetchSharedLists();
        }
      }
    } catch (err) {
      console.error("Failed to create/update shared list", err);
    } finally {
      setIsCreatingList(false);
    }
  };

  const startEditingList = (list: any) => {
    setEditingListId(list.id);
    setClientName(list.client_name);
    setSelectedProperties(list.property_ids);
    setIsSelecting(true);
    setActiveTab('properties');
  };

  const deleteSharedList = async (id: string) => {
    if (!confirm("Tem certeza que deseja excluir esta lista?")) return;
    try {
      const res = await fetch(`/api/shared-lists/${id}`, { 
        method: 'DELETE',
        headers: getHeaders()
      });
      if (res.ok) {
        fetchSharedLists();
      }
    } catch (err) {
      console.error("Failed to delete shared list", err);
    }
  };

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    const urls = importUrls.map(u => u.trim()).filter(u => u.startsWith('http'));
    if (urls.length === 0) return;

    setIsImporting(true);
    setError(null);
    
    const initialResults: ImportResult[] = urls.map(url => ({ url, status: 'pending' }));
    setImportResults(initialResults);

    for (let i = 0; i < urls.length; i++) {
      const currentUrl = urls[i];
      setImportResults(prev => prev.map((res, idx) => idx === i ? { ...res, status: 'loading' } : res));

      try {
        const proxyRes = await fetch('/api/proxy-fetch', {
          method: 'POST',
          headers: getHeaders(),
          body: JSON.stringify({ url: currentUrl })
        });

        if (!proxyRes.ok) {
          const errorData = await proxyRes.json();
          throw new Error(errorData.error || "Não foi possível acessar o site.");
        }
        
        const contentType = proxyRes.headers.get("content-type");
        let propertyData: Property;

        if (contentType && contentType.includes("application/json")) {
          const result = await proxyRes.json();
          if (result.isStructured) {
            propertyData = result.data;
          } else {
            throw new Error("Dados estruturados não encontrados.");
          }
        } else {
          const html = await proxyRes.text();
          const data = await extractPropertyData(html, currentUrl);
          propertyData = { ...data, url: currentUrl };
        }

        setImportResults(prev => prev.map((res, idx) => idx === i ? { ...res, status: 'success', data: propertyData } : res));
      } catch (err: any) {
        setImportResults(prev => prev.map((res, idx) => idx === i ? { ...res, status: 'error', error: err.message } : res));
      }
    }

    setIsImporting(false);
  };

  const addUrlField = () => setImportUrls([...importUrls, ""]);
  const removeUrlField = (index: number) => setImportUrls(importUrls.filter((_, i) => i !== index));
  const updateUrlField = (index: number, value: string) => {
    const newUrls = [...importUrls];
    newUrls[index] = value;
    setImportUrls(newUrls);
  };

  const handleManualSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (manualData.images.length === 0) {
      setError("Adicione pelo menos uma imagem.");
      return;
    }
    setIsSaving(true);
    try {
      const res = await fetch('/api/properties', {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(manualData)
      });
      if (res.ok) {
        await fetchProperties();
        setShowAddModal(false);
        setManualData({
          neighborhood: "",
          city: "",
          state: "",
          price: "",
          condo_fee: "",
          tax: "",
          type: "Apartamento",
          bedrooms: 0,
          bathrooms: 0,
          parking_spots: 0,
          area: "",
          description: "",
          images: [],
          url: "Manual",
          source: "Manual",
          operation_type: "Venda"
        });
      }
    } catch (err) {
      setError("Erro ao salvar imóvel manualmente.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files) handleFiles(files);
  };

  const handleFiles = (files: FileList) => {
    Array.from(files).forEach(file => {
      if (file.size > 5 * 1024 * 1024) return; // Skip files > 5MB
      const reader = new FileReader();
      reader.onloadend = () => {
        setManualData(prev => ({
          ...prev,
          images: [...prev.images, reader.result as string]
        }));
      };
      reader.readAsDataURL(file);
    });
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      handleFiles(files);
    }
  };

  const removeManualImage = (index: number) => {
    setManualData(prev => ({
      ...prev,
      images: prev.images.filter((_, i) => i !== index)
    }));
  };

  const saveAllProperties = async () => {
    const toSave = importResults.filter(r => r.status === 'success' && r.data).map(r => r.data!);
    if (toSave.length === 0) return;

    setIsSaving(true);
    try {
      for (const property of toSave) {
        await fetch('/api/properties', {
          method: 'POST',
          headers: getHeaders(),
          body: JSON.stringify(property)
        });
      }
      await fetchProperties();
      setShowAddModal(false);
      setImportResults([]);
      setImportUrls([""]);
    } catch (err) {
      setError("Erro ao salvar alguns imóveis.");
    } finally {
      setIsSaving(false);
    }
  };

  const deleteProperty = async (id: number) => {
    if (!confirm("Tem certeza que deseja remover este imóvel?")) return;
    try {
      await fetch('/api/properties/' + id, { 
        method: 'DELETE',
        headers: getHeaders()
      });
      setProperties(prev => prev.filter(p => p.id !== id));
    } catch (err) {
      console.error("Failed to delete", err);
    }
  };

  return (
    <div className="min-h-screen pb-20 bg-zinc-50">

      {/* Top Bar - Mobile First Header */}
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-zinc-100 px-4 py-3">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          {/* Logo Aligned Left */}
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-emerald-500 rounded-lg flex items-center justify-center text-white shadow-lg shadow-emerald-200">
              <Home size={18} />
            </div>
            <div className="text-left">
              <h1 className="text-base font-black tracking-tight text-zinc-900 leading-none">SuperLista</h1>
              <p className="text-[7px] font-black text-zinc-400 uppercase tracking-widest">Hub de Imóveis</p>
            </div>
          </div>

          {/* Broker Info Aligned Right */}
          <div className="flex items-center gap-3">
            <div className="text-right">
              <p className="text-xs font-black text-zinc-900 leading-tight">{brokerData.name}</p>
              <p className="text-[9px] font-bold text-zinc-400 uppercase tracking-widest">{brokerData.creci}</p>
            </div>
            <button 
              onClick={() => setShowBrokerModal(true)}
              className="w-10 h-10 rounded-full overflow-hidden border-2 border-emerald-500/20 hover:border-emerald-500 transition-all shadow-sm"
            >
              {brokerData.photo ? (
                <img src={brokerData.photo} className="w-full h-full object-cover" alt="Broker" />
              ) : (
                <div className="w-full h-full bg-zinc-100 flex items-center justify-center text-zinc-400">
                  <User size={20} />
                </div>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Floating Action Buttons - Mobile First Bottom Bar */}
      <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-4 w-full max-w-md">
        <button 
          onClick={() => setShowAddModal(true)}
          className="flex-1 flex items-center justify-center gap-2 py-4 bg-zinc-900 text-white rounded-2xl font-bold shadow-2xl hover:bg-zinc-800 transition-all active:scale-95"
        >
          <Plus size={20} />
          Novo Imóvel
        </button>
        
        <button 
          onClick={() => {
            if (isSelecting) {
              if (selectedProperties.length > 0) {
                setShowShareModal(true);
              } else {
                setIsSelecting(false);
                setEditingListId(null);
                setSelectedProperties([]);
                setClientName("");
              }
            } else {
              setIsSelecting(true);
            }
          }}
          className={`flex-1 flex items-center justify-center gap-2 py-4 rounded-2xl font-bold shadow-2xl transition-all active:scale-95 ${
            isSelecting 
              ? selectedProperties.length > 0 
                ? 'bg-emerald-500 text-white' 
                : 'bg-red-500 text-white'
              : 'bg-white text-zinc-900 border border-zinc-200'
          }`}
        >
          {isSelecting ? (
            selectedProperties.length > 0 ? (
              <>
                <Share2 size={20} />
                Finalizar ({selectedProperties.length})
              </>
            ) : (
              <>
                <X size={20} />
                Cancelar
              </>
            )
          ) : (
            <>
              <List size={20} />
              Criar Lista
            </>
          )}
        </button>
      </div>

      <main className="max-w-7xl mx-auto px-4 py-8 pb-32">
        {/* Stats / Welcome */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-2xl font-black text-zinc-900">
              {activeTab === 'properties' ? 'Seus Imóveis' : 'Minhas Listas'}
            </h2>
            {editingListId && (
              <div className="px-3 py-1 bg-emerald-100 text-emerald-700 rounded-lg font-bold text-[10px] flex items-center gap-1 animate-pulse">
                <AlertCircle size={12} />
                Editando: {clientName}
              </div>
            )}
          </div>
          <p className="text-zinc-500 text-sm">
            {activeTab === 'properties' 
              ? 'Gerencie sua carteira de imóveis importados.' 
              : 'Gerencie as seleções enviadas para seus clientes.'}
          </p>
        </div>

        {/* Tabs */}
        <div className="flex gap-8 border-b border-zinc-200 mb-8">
          <button 
            onClick={() => setActiveTab('properties')}
            className={`pb-4 text-sm font-black uppercase tracking-widest transition-all relative ${activeTab === 'properties' ? 'text-emerald-500' : 'text-zinc-400 hover:text-zinc-600'}`}
          >
            Imóveis
            {activeTab === 'properties' && <motion.div layoutId="tab" className="absolute bottom-0 left-0 right-0 h-1 bg-emerald-500 rounded-full" />}
          </button>
          <button 
            onClick={() => setActiveTab('lists')}
            className={`pb-4 text-sm font-black uppercase tracking-widest transition-all relative ${activeTab === 'lists' ? 'text-emerald-500' : 'text-zinc-400 hover:text-zinc-600'}`}
          >
            Minhas Listas
            {activeTab === 'lists' && <motion.div layoutId="tab" className="absolute bottom-0 left-0 right-0 h-1 bg-emerald-500 rounded-full" />}
          </button>
        </div>

        {activeTab === 'properties' ? (
          <>
            {/* Filters & Search */}
            <div className="flex flex-col md:flex-row gap-4 mb-8">
              <div className="relative flex-1">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-400" size={18} />
                <input 
                  type="text" 
                  placeholder="Buscar por título, endereço ou tipo..." 
                  className="w-full pl-12 pr-4 py-3 bg-white border border-zinc-200 rounded-2xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                />
              </div>
              <div className="flex gap-2">
                <select className="px-4 py-3 bg-white border border-zinc-200 rounded-2xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 font-medium text-zinc-700">
                  <option>Todos os tipos</option>
                  <option>Apartamento</option>
                  <option>Casa</option>
                  <option>Terreno</option>
                </select>
              </div>
            </div>

            {/* Property Grid */}
            {isLoading ? (
              <div className="flex flex-col items-center justify-center py-20">
                <Loader2 className="animate-spin text-emerald-500 mb-4" size={40} />
                <p className="text-zinc-500 font-medium">Carregando sua carteira...</p>
              </div>
            ) : properties.length === 0 ? (
              <div className="bg-white border-2 border-dashed border-zinc-200 rounded-3xl p-20 flex flex-col items-center justify-center text-center">
                <div className="w-20 h-20 bg-zinc-50 rounded-full flex items-center justify-center text-zinc-300 mb-6">
                  <Building2 size={40} />
                </div>
                <h3 className="text-xl font-bold text-zinc-900 mb-2">Nenhum imóvel cadastrado</h3>
                <p className="text-zinc-500 max-w-sm mb-8">Comece importando um imóvel de plataformas como Zap, Viva Real ou QuintoAndar.</p>
                <button 
                  onClick={() => setShowAddModal(true)}
                  className="px-8 py-3 bg-zinc-900 text-white rounded-2xl font-bold hover:bg-zinc-800 transition-all"
                >
                  Importar Primeiro Imóvel
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                <AnimatePresence mode="popLayout">
                  {properties.map(property => (
                    <PropertyCard 
                      key={property.id} 
                      property={property} 
                      onDelete={deleteProperty}
                      showSelection={isSelecting}
                      isSelected={selectedProperties.includes(property.id!)}
                      onSelect={toggleSelection}
                    />
                  ))}
                </AnimatePresence>
              </div>
            )}
          </>
        ) : (
          <div className="space-y-6">
            {sharedLists.length === 0 ? (
              <div className="bg-white border-2 border-dashed border-zinc-200 rounded-3xl p-20 flex flex-col items-center justify-center text-center">
                <div className="w-20 h-20 bg-zinc-50 rounded-full flex items-center justify-center text-zinc-300 mb-6">
                  <Share2 size={40} />
                </div>
                <h2 className="text-2xl font-black text-zinc-900 mb-2">Nenhuma lista criada</h2>
                <p className="text-zinc-500 mb-8 max-w-md mx-auto">Selecione imóveis na aba ao lado para criar sua primeira lista personalizada.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {sharedLists.map(list => (
                  <div key={list.id} className="bg-white border border-zinc-200 rounded-3xl p-6 shadow-sm hover:shadow-md transition-all">
                    <div className="flex justify-between items-start mb-4">
                      <div>
                        <h3 className="text-xl font-black text-zinc-900">{list.client_name}</h3>
                        <p className="text-sm text-zinc-500 font-medium">{list.property_ids.length} imóveis selecionados</p>
                      </div>
                      <div className="flex gap-2">
                        <button 
                          onClick={() => startEditingList(list)}
                          className="p-2 text-zinc-400 hover:text-emerald-500 hover:bg-emerald-50 rounded-xl transition-all"
                          title="Editar Lista"
                        >
                          <Plus size={20} />
                        </button>
                        <button 
                          onClick={() => deleteSharedList(list.id)}
                          className="p-2 text-zinc-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-all"
                          title="Excluir Lista"
                        >
                          <Trash2 size={20} />
                        </button>
                      </div>
                    </div>
                    
                    <div className="flex items-center gap-3 pt-4 border-t border-zinc-100">
                      <button 
                        onClick={() => {
                          const link = `${window.location.origin}/shared/${list.id}`;
                          navigator.clipboard.writeText(link);
                          alert("Link copiado!");
                        }}
                        className="flex-1 flex items-center justify-center gap-2 py-3 bg-zinc-900 text-white rounded-xl font-bold text-sm hover:bg-zinc-800 transition-all"
                      >
                        <Copy size={16} />
                        Copiar Link
                      </button>
                      <a 
                        href={`https://wa.me/?text=${encodeURIComponent(`Olá ${list.client_name}, preparei uma seleção de imóveis exclusiva para você: ${window.location.origin}/shared/${list.id}`)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-3 bg-[#25D366] text-white rounded-xl hover:opacity-90 transition-all"
                      >
                        <Share2 size={20} />
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Share Modal */}
      <AnimatePresence>
        {showShareModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowShareModal(false)}
              className="absolute inset-0 bg-zinc-900/60 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl overflow-hidden"
            >
              <div className="p-8">
                <div className="flex items-center justify-between mb-8">
                  <h2 className="text-2xl font-black text-zinc-900">
                    {editingListId ? 'Atualizar Lista' : 'Compartilhar Lista'}
                  </h2>
                  <button onClick={() => setShowShareModal(false)} className="p-2 hover:bg-zinc-100 rounded-full transition-colors">
                    <X size={20} className="text-zinc-400" />
                  </button>
                </div>

                {!sharedLink ? (
                  <div className="space-y-6">
                    <div>
                      <label className="block text-xs font-black text-zinc-400 uppercase tracking-widest mb-2">Nome do Cliente</label>
                      <input 
                        type="text" 
                        value={clientName}
                        onChange={(e) => setClientName(e.target.value)}
                        placeholder="Ex: Maria Silva"
                        className="w-full px-5 py-4 bg-zinc-50 border border-zinc-200 rounded-2xl focus:ring-2 focus:ring-emerald-500 outline-none transition-all font-bold"
                      />
                    </div>
                    
                    <div className="p-4 bg-emerald-50 rounded-2xl border border-emerald-100">
                      <p className="text-sm font-bold text-emerald-800 flex items-center gap-2">
                        <CheckCircle size={16} />
                        {selectedProperties.length} imóveis selecionados
                      </p>
                    </div>

                    <button 
                      onClick={handleCreateSharedList}
                      disabled={!clientName || selectedProperties.length === 0 || isCreatingList}
                      className="w-full py-4 bg-emerald-500 text-white rounded-2xl font-bold hover:bg-emerald-600 transition-all shadow-lg shadow-emerald-100 disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      {isCreatingList ? <Loader2 className="animate-spin" size={20} /> : (editingListId ? "Salvar Alterações" : "Gerar Link de Acesso")}
                    </button>
                  </div>
                ) : (
                  <div className="space-y-6">
                    <div className="p-6 bg-emerald-50 rounded-3xl border border-emerald-100 text-center">
                      <div className="w-16 h-16 bg-emerald-500 rounded-full flex items-center justify-center mx-auto mb-4 text-white shadow-lg">
                        <Check size={32} strokeWidth={3} />
                      </div>
                      <h3 className="text-xl font-black text-emerald-900 mb-2">Link Gerado!</h3>
                      <p className="text-emerald-700 text-sm font-medium">Agora você pode enviar esta lista personalizada para {clientName}.</p>
                    </div>

                    <div className="relative">
                      <input 
                        readOnly
                        value={sharedLink}
                        className="w-full px-5 py-4 bg-zinc-50 border border-zinc-200 rounded-2xl font-mono text-xs text-zinc-500 pr-24 outline-none"
                      />
                      <button 
                        onClick={() => {
                          navigator.clipboard.writeText(sharedLink);
                          alert("Link copiado!");
                        }}
                        className="absolute right-2 top-2 bottom-2 px-4 bg-zinc-900 text-white rounded-xl text-xs font-bold hover:bg-zinc-800 transition-all"
                      >
                        Copiar
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <a 
                        href={`https://wa.me/?text=${encodeURIComponent(`Olá ${clientName}, preparei uma seleção de imóveis exclusiva para você: ${sharedLink}`)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-center gap-2 py-4 bg-[#25D366] text-white rounded-2xl font-bold hover:opacity-90 transition-all shadow-lg shadow-green-100"
                      >
                        <Share2 size={18} />
                        WhatsApp
                      </a>
                      <button 
                        onClick={() => setShowShareModal(false)}
                        className="py-4 bg-zinc-100 text-zinc-900 rounded-2xl font-bold hover:bg-zinc-200 transition-all"
                      >
                        Fechar
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Broker Profile Modal */}
      <AnimatePresence>
        {showBrokerModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowBrokerModal(false)}
              className="absolute inset-0 bg-zinc-900/60 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl overflow-hidden"
            >
              <div className="p-8">
                <div className="flex items-center justify-between mb-8">
                  <h2 className="text-2xl font-black text-zinc-900">Perfil do Corretor</h2>
                  <button onClick={() => setShowBrokerModal(false)} className="p-2 hover:bg-zinc-100 rounded-full transition-colors">
                    <X size={20} className="text-zinc-400" />
                  </button>
                </div>

                <form onSubmit={handleBrokerSave} className="space-y-6">
                  <div className="flex flex-col items-center mb-6">
                    <div className="relative group">
                      <div className="w-32 h-32 rounded-full overflow-hidden border-4 border-emerald-500 bg-zinc-100 shadow-xl">
                        {brokerData.photo ? (
                          <img src={brokerData.photo} className="w-full h-full object-cover" alt="Preview" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-zinc-400">
                            <User size={48} />
                          </div>
                        )}
                      </div>
                      <label className="absolute bottom-0 right-0 p-3 bg-zinc-900 text-white rounded-full shadow-lg cursor-pointer hover:bg-zinc-800 transition-all">
                        <Camera size={20} />
                        <input type="file" className="hidden" accept="image/*" onChange={handleBrokerPhoto} />
                      </label>
                    </div>
                    <p className="text-[10px] uppercase tracking-widest text-zinc-400 font-black mt-4">Foto de Perfil</p>
                  </div>

                  <div className="grid grid-cols-1 gap-4">
                    <div>
                      <label className="block text-xs font-black text-zinc-400 uppercase tracking-widest mb-2">Nome Completo</label>
                      <input 
                        type="text" 
                        required
                        value={brokerData.name}
                        onChange={(e) => setBrokerData({ ...brokerData, name: e.target.value })}
                        className="w-full px-5 py-4 bg-zinc-50 border border-zinc-200 rounded-2xl focus:ring-2 focus:ring-emerald-500 outline-none transition-all font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-black text-zinc-400 uppercase tracking-widest mb-2">Telefone / WhatsApp</label>
                      <input 
                        type="text" 
                        required
                        value={brokerData.phone}
                        onChange={(e) => setBrokerData({ ...brokerData, phone: e.target.value })}
                        placeholder="(00) 00000-0000"
                        className="w-full px-5 py-4 bg-zinc-50 border border-zinc-200 rounded-2xl focus:ring-2 focus:ring-emerald-500 outline-none transition-all font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-black text-zinc-400 uppercase tracking-widest mb-2">CRECI</label>
                      <input 
                        type="text" 
                        required
                        value={brokerData.creci}
                        onChange={(e) => setBrokerData({ ...brokerData, creci: e.target.value })}
                        className="w-full px-5 py-4 bg-zinc-50 border border-zinc-200 rounded-2xl focus:ring-2 focus:ring-emerald-500 outline-none transition-all font-bold"
                      />
                    </div>
                  </div>

                  <div className="flex flex-col gap-3">
                    <button 
                      type="submit"
                      className="w-full py-4 bg-emerald-500 text-white rounded-2xl font-bold hover:bg-emerald-600 transition-all shadow-lg shadow-emerald-100 flex items-center justify-center gap-2"
                    >
                      Salvar Perfil
                    </button>
                    <button 
                      type="button"
                      onClick={handleLogout}
                      className="w-full py-4 bg-zinc-100 text-zinc-500 rounded-2xl font-bold hover:bg-zinc-200 transition-all flex items-center justify-center gap-2"
                    >
                      <X size={18} />
                      Sair / Trocar Perfil
                    </button>
                  </div>
                </form>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Add Modal */}
      <AnimatePresence>
        {showAddModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !isImporting && setShowAddModal(false)}
              className="absolute inset-0 bg-zinc-900/60 backdrop-blur-sm"
            />
            
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl overflow-hidden"
            >
              <div className="p-6 border-b border-zinc-100 flex justify-between items-center">
                <div className="flex gap-4">
                  <button 
                    onClick={() => setAddMode('import')}
                    className={`text-xl font-black transition-colors ${addMode === 'import' ? 'text-zinc-900' : 'text-zinc-300 hover:text-zinc-400'}`}
                  >
                    Importar
                  </button>
                  <button 
                    onClick={() => setAddMode('manual')}
                    className={`text-xl font-black transition-colors ${addMode === 'manual' ? 'text-zinc-900' : 'text-zinc-300 hover:text-zinc-400'}`}
                  >
                    Manual
                  </button>
                </div>
                <button 
                  onClick={() => setShowAddModal(false)}
                  className="p-2 hover:bg-zinc-100 rounded-full transition-colors"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="p-8">
                {addMode === 'import' ? (
                  importResults.length === 0 ? (
                    <form onSubmit={handleImport} className="space-y-6">
                      <div className="space-y-4">
                        <label className="block text-sm font-bold text-zinc-700">URLs dos Imóveis</label>
                        
                        <div className="max-h-[300px] overflow-y-auto pr-2 space-y-3 scrollbar-hide">
                          {importUrls.map((url, index) => (
                            <div key={index} className="flex gap-2">
                              <div className="relative flex-1">
                                <LinkIcon className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-400" size={16} />
                                <input 
                                  type="url"
                                  required
                                  value={url}
                                  onChange={(e) => updateUrlField(index, e.target.value)}
                                  placeholder="https://www.zapimoveis.com.br/imovel/..." 
                                  className="w-full pl-10 pr-4 py-3 bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all font-medium text-sm"
                                />
                              </div>
                              {importUrls.length > 1 && (
                                <button 
                                  type="button"
                                  onClick={() => removeUrlField(index)}
                                  className="p-3 text-zinc-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-all"
                                >
                                  <Trash2 size={18} />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>

                        <button 
                          type="button"
                          onClick={addUrlField}
                          className="flex items-center gap-2 text-sm font-bold text-emerald-600 hover:text-emerald-700 transition-colors py-2"
                        >
                          <Plus size={18} />
                          Adicionar outro link
                        </button>
                        
                        <p className="text-xs text-zinc-400 font-medium">
                          Cole os links dos anúncios. A IA processará cada um deles individualmente.
                        </p>
                      </div>

                      {error && (
                        <div className="p-4 bg-red-50 border border-red-100 rounded-2xl flex items-start gap-3 text-red-600">
                          <AlertCircle size={20} className="shrink-0 mt-0.5" />
                          <p className="text-sm font-medium">{error}</p>
                        </div>
                      )}

                      <button 
                        type="submit"
                        disabled={isImporting}
                        className="w-full py-4 bg-emerald-500 text-white rounded-2xl font-bold hover:bg-emerald-600 transition-all shadow-lg shadow-emerald-100 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                      >
                        {isImporting ? (
                          <>
                            <Loader2 className="animate-spin" size={20} />
                            Processando Lista...
                          </>
                        ) : (
                          <>
                            Analisar Imóveis
                            <ChevronRight size={20} />
                          </>
                        )}
                      </button>
                    </form>
                  ) : (
                    <div className="space-y-6">
                      <div className="max-h-[400px] overflow-y-auto space-y-3 pr-2 scrollbar-hide">
                        {importResults.map((result, idx) => (
                          <div key={idx} className="p-4 bg-zinc-50 rounded-2xl border border-zinc-100">
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-[10px] text-zinc-400 font-bold truncate max-w-[200px]">{result.url}</span>
                              {result.status === 'loading' && <Loader2 className="animate-spin text-emerald-500" size={14} />}
                              {result.status === 'success' && <CheckCircle2 className="text-emerald-500" size={14} />}
                              {result.status === 'error' && <AlertCircle className="text-red-500" size={14} />}
                            </div>
                            
                            {result.status === 'success' && result.data && (
                              <div className="flex items-center gap-3">
                                <img 
                                  src={result.data.images[0]} 
                                  className="w-12 h-12 rounded-lg object-cover border border-zinc-200" 
                                  alt="Preview"
                                  referrerPolicy="no-referrer"
                                />
                                <div>
                                  <p className="text-sm font-bold text-zinc-900">{result.data.neighborhood}, {result.data.city}</p>
                                  <p className="text-xs text-emerald-600 font-bold">{result.data.price}</p>
                                </div>
                              </div>
                            )}
                            
                            {result.status === 'error' && (
                              <p className="text-xs text-red-500 font-medium">{result.error}</p>
                            )}
                          </div>
                        ))}
                      </div>

                      <div className="flex gap-3">
                        <button 
                          onClick={() => { setImportResults([]); setImportUrls([""]); }}
                          disabled={isImporting}
                          className="flex-1 py-4 bg-zinc-100 text-zinc-600 rounded-2xl font-bold hover:bg-zinc-200 transition-all disabled:opacity-50"
                        >
                          Limpar
                        </button>
                        <button 
                          onClick={saveAllProperties}
                          disabled={isSaving || isImporting || !importResults.some(r => r.status === 'success')}
                          className="flex-[2] py-4 bg-emerald-500 text-white rounded-2xl font-bold hover:bg-emerald-600 transition-all shadow-lg shadow-emerald-100 flex items-center justify-center gap-2 disabled:opacity-50"
                        >
                          {isSaving ? <Loader2 className="animate-spin" size={20} /> : `Salvar ${importResults.filter(r => r.status === 'success').length} Imóveis`}
                        </button>
                      </div>
                    </div>
                  )
                ) : (
                  <form onSubmit={handleManualSave} className="space-y-6 max-h-[60vh] overflow-y-auto pr-2 scrollbar-hide">
                    {/* Image Upload */}
                    <div className="space-y-4">
                      <label className="block text-sm font-bold text-zinc-700">Imagens do Imóvel</label>
                      <div 
                        className="border-2 border-dashed border-zinc-200 rounded-2xl p-8 flex flex-col items-center justify-center text-center hover:border-emerald-500 hover:bg-emerald-50/30 transition-all cursor-pointer relative"
                        onClick={() => document.getElementById('manual-image-input')?.click()}
                        onDragOver={handleDragOver}
                        onDrop={handleDrop}
                      >
                        <input 
                          id="manual-image-input"
                          type="file" 
                          multiple 
                          accept="image/*" 
                          className="hidden" 
                          onChange={handleImageUpload}
                        />
                        <div className="w-12 h-12 bg-emerald-50 rounded-full flex items-center justify-center text-emerald-500 mb-3">
                          <Upload size={24} />
                        </div>
                        <p className="text-sm font-bold text-zinc-900">Clique ou arraste imagens</p>
                        <p className="text-xs text-zinc-500 mt-1">PNG, JPG ou WEBP (Max 5MB cada)</p>
                      </div>

                      {manualData.images.length > 0 && (
                        <div className="grid grid-cols-4 gap-2">
                          {manualData.images.map((img, idx) => (
                            <div key={idx} className="relative group aspect-square">
                              <img src={img} className="w-full h-full object-cover rounded-xl border border-zinc-100" alt="Preview" />
                              <button 
                                type="button"
                                onClick={(e) => { e.stopPropagation(); removeManualImage(idx); }}
                                className="absolute -top-2 -right-2 p-1 bg-red-500 text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity shadow-lg"
                              >
                                <X size={12} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Basic Info */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="sm:col-span-1">
                        <label className="block text-[10px] uppercase font-bold text-zinc-400 mb-1">Bairro</label>
                        <input 
                          required
                          value={manualData.neighborhood}
                          onChange={e => setManualData({...manualData, neighborhood: e.target.value})}
                          className="w-full p-3 bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 font-medium text-sm"
                        />
                      </div>
                      <div className="sm:col-span-1">
                        <label className="block text-[10px] uppercase font-bold text-zinc-400 mb-1">Cidade</label>
                        <input 
                          required
                          value={manualData.city}
                          onChange={e => setManualData({...manualData, city: e.target.value})}
                          className="w-full p-3 bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 font-medium text-sm"
                        />
                      </div>
                      <div className="sm:col-span-1">
                        <label className="block text-[10px] uppercase font-bold text-zinc-400 mb-1">Estado (UF)</label>
                        <input 
                          required
                          maxLength={2}
                          value={manualData.state}
                          onChange={e => setManualData({...manualData, state: e.target.value.toUpperCase()})}
                          className="w-full p-3 bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 font-medium text-sm"
                        />
                      </div>
                    </div>

                    {/* Financial Info */}
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                      <div className="sm:col-span-1">
                        <label className="block text-[10px] uppercase font-bold text-zinc-400 mb-1">Operação</label>
                        <select 
                          value={manualData.operation_type}
                          onChange={e => setManualData({...manualData, operation_type: e.target.value})}
                          className="w-full p-3 bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 font-medium text-sm"
                        >
                          <option value="Venda">Venda</option>
                          <option value="Aluguel">Aluguel</option>
                        </select>
                      </div>
                      <div className="sm:col-span-1">
                        <label className="block text-[10px] uppercase font-bold text-zinc-400 mb-1">Valor</label>
                        <input 
                          required
                          placeholder="R$ 0,00"
                          value={manualData.price}
                          onChange={e => setManualData({...manualData, price: e.target.value})}
                          className="w-full p-3 bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 font-medium text-sm"
                        />
                      </div>
                      <div className="sm:col-span-1">
                        <label className="block text-[10px] uppercase font-bold text-zinc-400 mb-1">Condomínio</label>
                        <input 
                          placeholder="R$ 0,00"
                          value={manualData.condo_fee}
                          onChange={e => setManualData({...manualData, condo_fee: e.target.value})}
                          className="w-full p-3 bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 font-medium text-sm"
                        />
                      </div>
                      <div className="sm:col-span-1">
                        <label className="block text-[10px] uppercase font-bold text-zinc-400 mb-1">IPTU</label>
                        <input 
                          placeholder="R$ 0,00"
                          value={manualData.tax}
                          onChange={e => setManualData({...manualData, tax: e.target.value})}
                          className="w-full p-3 bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 font-medium text-sm"
                        />
                      </div>
                    </div>

                    {/* Specs */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                      <div>
                        <label className="block text-[10px] uppercase font-bold text-zinc-400 mb-1">Metragem</label>
                        <input 
                          required
                          placeholder="0m²"
                          value={manualData.area}
                          onChange={e => setManualData({...manualData, area: e.target.value})}
                          className="w-full p-3 bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 font-medium text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] uppercase font-bold text-zinc-400 mb-1">Quartos</label>
                        <input 
                          type="number"
                          value={manualData.bedrooms}
                          onChange={e => setManualData({...manualData, bedrooms: parseInt(e.target.value) || 0})}
                          className="w-full p-3 bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 font-medium text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] uppercase font-bold text-zinc-400 mb-1">Banheiros</label>
                        <input 
                          type="number"
                          value={manualData.bathrooms}
                          onChange={e => setManualData({...manualData, bathrooms: parseInt(e.target.value) || 0})}
                          className="w-full p-3 bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 font-medium text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] uppercase font-bold text-zinc-400 mb-1">Vagas</label>
                        <input 
                          type="number"
                          value={manualData.parking_spots}
                          onChange={e => setManualData({...manualData, parking_spots: parseInt(e.target.value) || 0})}
                          className="w-full p-3 bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 font-medium text-sm"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] uppercase font-bold text-zinc-400 mb-1">Descrição</label>
                      <textarea 
                        rows={3}
                        value={manualData.description}
                        onChange={e => setManualData({...manualData, description: e.target.value})}
                        className="w-full p-3 bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 font-medium text-sm"
                      />
                    </div>

                    {error && (
                      <div className="p-4 bg-red-50 border border-red-100 rounded-2xl flex items-start gap-3 text-red-600">
                        <AlertCircle size={20} className="shrink-0 mt-0.5" />
                        <p className="text-sm font-medium">{error}</p>
                      </div>
                    )}

                    <button 
                      type="submit"
                      disabled={isSaving}
                      className="w-full py-4 bg-emerald-500 text-white rounded-2xl font-bold hover:bg-emerald-600 transition-all shadow-lg shadow-emerald-100 disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      {isSaving ? <Loader2 className="animate-spin" size={20} /> : "Cadastrar Imóvel"}
                    </button>
                  </form>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

// --- Shared Page Component ---

const SharedPage = () => {
  const { id } = useParams();
  const [data, setData] = useState<SharedList | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchList = async () => {
      try {
        const res = await fetch(`/api/shared-lists/${id}`);
        if (res.ok) {
          const listData = await res.json();
          setData(listData);
        }
      } catch (err) {
        console.error("Failed to fetch shared list", err);
      } finally {
        setLoading(false);
      }
    };
    fetchList();
  }, [id]);

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-zinc-50">
        <Loader2 className="animate-spin text-emerald-500 mb-4" size={40} />
        <p className="text-zinc-500 font-medium">Carregando lista personalizada...</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-zinc-50 p-4 text-center">
        <AlertCircle className="text-red-500 mb-4" size={48} />
        <h1 className="text-2xl font-black text-zinc-900 mb-2">Lista não encontrada</h1>
        <p className="text-zinc-500">O link pode ter expirado ou está incorreto.</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-50 pb-20">
      {/* Broker Header */}
      <header className="bg-white border-b border-zinc-200 sticky top-0 z-40 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-full overflow-hidden border-2 border-emerald-500 bg-zinc-100 shrink-0">
              {data.broker.photo ? (
                <img src={data.broker.photo} className="w-full h-full object-cover" alt={data.broker.name} />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-zinc-400">
                  <User size={24} />
                </div>
              )}
            </div>
            <div>
              <h2 className="text-lg font-black text-zinc-900 leading-tight">{data.broker.name}</h2>
              <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1">
                <span className="text-xs font-bold text-zinc-500 flex items-center gap-1">
                  <Share2 size={12} className="text-emerald-500" />
                  {data.broker.phone}
                </span>
                <span className="text-xs font-bold text-zinc-500 flex items-center gap-1">
                  <Award size={12} className="text-emerald-500" />
                  CRECI: {data.broker.creci}
                </span>
              </div>
            </div>
          </div>
          <div className="hidden sm:block text-right">
            <p className="text-[10px] uppercase tracking-widest text-zinc-400 font-black mb-1">Atendimento para</p>
            <p className="text-sm font-black text-emerald-600">{data.client_name}</p>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-10">
        <div className="mb-10">
          <h1 className="text-3xl font-black text-zinc-900 mb-2">Imóveis Selecionados</h1>
          <p className="text-zinc-500">Olá {data.client_name}, preparei esta seleção exclusiva de imóveis para você.</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {data.properties.map(property => (
            <PropertyCard key={property.id} property={property} hideDelete />
          ))}
        </div>
      </main>

      {/* Mobile Client Name */}
      <div className="sm:hidden fixed bottom-6 left-1/2 -translate-x-1/2 bg-white/90 backdrop-blur-md border border-zinc-200 px-6 py-3 rounded-full shadow-xl z-50">
        <p className="text-[10px] uppercase tracking-widest text-zinc-400 font-black text-center">Atendimento para</p>
        <p className="text-sm font-black text-emerald-600 text-center">{data.client_name}</p>
      </div>
    </div>
  );
};
