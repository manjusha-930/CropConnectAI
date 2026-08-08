import { useEffect, useState } from "react";
import { Languages, CheckCircle2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const languages = [
  { code: "en", name: "ENGLISH", nativeName: "English" },
  { code: "hi", name: "HINDI", nativeName: "हिंदी" },
  { code: "mr", name: "MARATHI", nativeName: "मराठी" },
  { code: "gu", name: "GUJARATI", nativeName: "ગુજરાતી" },
  { code: "te", name: "TELUGU", nativeName: "తెలుగు" },
  { code: "ta", name: "TAMIL", nativeName: "தமிழ்" },
  { code: "kn", name: "KANNADA", nativeName: "ಕನ್ನಡ" },
  { code: "pa", name: "PUNJABI", nativeName: "ਪੰਜਾਬੀ" },
  { code: "bn", name: "BENGALI", nativeName: "বাংলা" },
  { code: "ml", name: "MALAYALAM", nativeName: "മലയാളം" },
];

export default function LanguageSelector({ className }: { className?: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const [currentLang, setCurrentLang] = useState("en");

  useEffect(() => {
    if (document.getElementById("google-translate-script")) return;

    // Define the global callback
    (window as any).googleTranslateElementInit = () => {
      if ((window as any).google && (window as any).google.translate) {
        new (window as any).google.translate.TranslateElement(
          {
            pageLanguage: "en",
            includedLanguages: "en,hi,bn,te,mr,ta,ur,gu,kn,ml,pa,as,or",
            layout: (window as any).google.translate.TranslateElement.InlineLayout.SIMPLE,
            autoDisplay: false,
          },
          "google_translate_element"
        );
      }
    };

    const addScript = document.createElement("script");
    addScript.id = "google-translate-script";
    addScript.src = "https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit";
    addScript.async = true;
    document.body.appendChild(addScript);
  }, []);

  const handleLanguageSelect = (code: string) => {
    setCurrentLang(code);
    
    // 1. Try to use the Google Translate combo box if it exists
    const selectEl = document.querySelector(".goog-te-combo") as HTMLSelectElement;
    if (selectEl) {
      selectEl.value = code;
      selectEl.dispatchEvent(new Event("change", { bubbles: true }));
    }
    
    // 2. Fallback / Speed optimization: set the cookie directly
    // The cookie format for Google Translate is /auto/TARGET_LANG
    const domain = window.location.hostname;
    document.cookie = `googtrans=/auto/${code}; domain=${domain}; path=/`;
    document.cookie = `googtrans=/auto/${code}; path=/`;
    
    // If selectEl wasn't found or just to ensure it applies fast if the script is slow:
    if (!selectEl) {
      window.location.reload();
    }
    
    setIsOpen(false);
  };

  return (
    <>
      <button 
        onClick={() => setIsOpen(true)}
        className={`flex items-center justify-center h-12 w-12 rounded-full bg-primary text-primary-foreground shadow-lg transition-transform hover:scale-105 z-50 ${className || ''}`}
        title="Change Language"
      >
        <Languages className="h-6 w-6" />
      </button>

      <div id="google_translate_element" className="pointer-events-none"></div>

      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="sm:max-w-[750px] p-6 sm:p-10 rounded-[2rem] bg-background/95 backdrop-blur-xl border-border/50">
          <DialogHeader className="text-center mb-8 relative">
            <div className="mx-auto bg-[#4CAF50] text-white w-16 h-16 rounded-full flex items-center justify-center mb-6 shadow-md">
              <Languages className="h-8 w-8" />
            </div>
            <DialogTitle className="text-3xl font-bold text-center text-foreground font-display">
              Select Regional Language
            </DialogTitle>
            <p className="text-center text-muted-foreground mt-2 text-lg">
              Choose your preferred language for CropConnect
            </p>
          </DialogHeader>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
            {languages.map((lang) => {
              const isSelected = currentLang === lang.code;
              return (
                <button
                  key={lang.code}
                  onClick={() => handleLanguageSelect(lang.code)}
                  className={`relative flex flex-col items-center justify-center p-4 h-28 rounded-2xl transition-all border-2 ${
                    isSelected 
                      ? "border-[#4CAF50] bg-[#4CAF50]/5 shadow-sm" 
                      : "border-transparent bg-card shadow-[0_4px_14px_-4px_rgba(0,0,0,0.08)] hover:shadow-lg hover:-translate-y-1"
                  }`}
                >
                  {isSelected && (
                    <div className="absolute top-2 right-2 bg-background rounded-full">
                      <CheckCircle2 className="h-5 w-5 text-[#4CAF50] fill-[#4CAF50] stroke-background" />
                    </div>
                  )}
                  <span className="text-xl font-bold text-foreground mb-1 font-display">
                    {lang.nativeName}
                  </span>
                  <span className="text-[11px] font-bold text-foreground/60 tracking-widest uppercase mt-1">
                    {lang.name}
                  </span>
                </button>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>

      <style dangerouslySetInnerHTML={{__html: `
        #google_translate_element { opacity: 0; width: 0; height: 0; position: absolute; overflow: hidden; z-index: -1; }
        .goog-te-banner-frame.skiptranslate { display: none !important; }
        body { top: 0px !important; }
        #goog-gt-tt, .goog-te-balloon-frame { display: none !important; }
        .goog-text-highlight { background-color: transparent !important; border: none !important; box-shadow: none !important; }
      `}} />
    </>
  );
}
