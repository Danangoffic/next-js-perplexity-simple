'use client';

import { useState, useRef, useEffect } from 'react';
import { useChatStore } from '@/store/chatStore';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeRaw from 'rehype-raw';
import { ChevronUpIcon, XMarkIcon, ChevronDownIcon } from '@heroicons/react/24/outline'; // Ikon untuk tombol dan dropdown

interface ChatProps {}

export default function Chat() {
  const { messages, addMessage, clearMessages, selectedModel, setSelectedModel } = useChatStore();
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [streamingContent, setStreamingContent] = useState('');
  const [abortController, setAbortController] = useState<AbortController | null>(null);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false); // State baru untuk dropdown
  const dropdownRef = useRef<HTMLDivElement>(null); // Ref untuk menutup dropdown saat klik luar

  // Tutup dropdown saat klik luar
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Tutup dropdown saat tekan ESC
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsDropdownOpen(false);
      }
    };

    if (isDropdownOpen) {
      document.addEventListener('keydown', handleKeyDown);
      return () => document.removeEventListener('keydown', handleKeyDown);
    }
  }, [isDropdownOpen]);

  const handleModelSelect = (model: 'sonar' | 'sonar-pro' | 'sonar-reasoning') => {
    setSelectedModel(model);
    setIsDropdownOpen(false); // Tutup dropdown setelah pilih
  };

  const modelOptions = [
    { value: 'sonar' as const, label: 'Sonar' },
    { value: 'sonar-pro' as const, label: 'Sonar Pro' },
    { value: 'sonar-reasoning' as const, label: 'Sonar Reasoning' },
  ] as const;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;

    const userMessage = { id: Date.now().toString(), role: 'user' as const, content: input };
    addMessage(userMessage);
    setInput('');
    setIsLoading(true);
    setStreamingContent('');

    const controller = new AbortController();
    setAbortController(controller);

    const tempAssistantId = (Date.now() + 1).toString();
    const tempAssistantMessage = {
      id: tempAssistantId,
      role: 'assistant' as const,
      content: '',
      isStreaming: true,
    };
    addMessage(tempAssistantMessage);

    let accumulatedContent = '';

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: input, model: selectedModel }),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      if (!response.body) {
        throw new Error('No response body');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();

      while (true) {
        if (controller.signal.aborted) {
          console.log('Stream dibatalkan oleh user');
          updateStreamingMessage(tempAssistantId, accumulatedContent, false);
          break;
        }

        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value);
        const lines = chunk.split('\n\n');

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const dataStr = line.slice(6);
            if (dataStr === '[DONE]') {
              setStreamingContent(accumulatedContent);
              updateStreamingMessage(tempAssistantId, accumulatedContent, false);
              break;
            }

            try {
              const data = JSON.parse(dataStr);
              if (data.delta) {
                accumulatedContent += data.delta;
                setStreamingContent(accumulatedContent);
                updateStreamingMessage(tempAssistantId, accumulatedContent, true);
              } else if (data.error) {
                throw new Error(data.error);
              }
            } catch (parseError) {
              console.error('Parse error:', parseError);
            }
          }
        }
      }

      reader.releaseLock();
    } catch (error) {
      if (error instanceof Error) {
        if (error.name === 'AbortError') {
          updateStreamingMessage(tempAssistantId, accumulatedContent || 'Proses dibatalkan.', false);
        } else {
          console.error('Error:', error);
          updateStreamingMessage(tempAssistantId, 'Maaf, terjadi kesalahan saat mengirim pesan. Silakan coba lagi.', false);
        }
      } else {
        console.error('Unexpected error:', error);
        updateStreamingMessage(tempAssistantId, 'Maaf, terjadi kesalahan tak terduga.', false);
      }
    } finally {
      setIsLoading(false);
      setAbortController(null);
    }
  };

  const handleStop = () => {
    if (abortController) {
      abortController.abort();
    }
  };

  const updateStreamingMessage = (id: string, content: string, isStreaming: boolean) => {
    useChatStore.getState().updateMessage(id, { content, isStreaming });
  };

  const renderContent = (content: string, role: 'user' | 'assistant', isStreaming?: boolean) => {
    if (role === 'user') {
      return <span className="text-white">{content}</span>;
    }

    if (isStreaming) {
      return (
        <div className="prose prose-invert prose-sm max-w-none">
          <span dangerouslySetInnerHTML={{ __html: content.replace(/\n/g, '<br>') }} />
          <span className="animate-pulse">|</span>
        </div>
      );
    }

    return (
      <div className="prose prose-invert prose-sm max-w-none">
        <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeRaw]}>
          {content}
        </ReactMarkdown>
      </div>
    );
  };

  // Komponen ikon inline sederhana (SVG) - fallback jika Heroicons tidak tersedia
  const ChevronUpIcon = () => (
    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
    </svg>
  );

  const XMarkIcon = () => (
    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
    </svg>
  );

  return (
    <div className="flex flex-col h-screen max-w-4xl mx-auto p-4 bg-gray-900 text-white">
      <div className="flex-1 overflow-y-auto space-y-4 p-4 bg-gray-800 rounded-xl shadow-lg">
        {messages.length === 0 ? (
          <p className="text-center text-gray-400">Mulai chat dengan AI Perplexity!</p>
        ) : (
          messages.map((msg) => (
            <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-xl px-4 py-2 rounded-lg ${
                  msg.role === 'user' ? 'bg-blue-600' : 'bg-gray-700'
                }`}
              >
                {renderContent(msg.content, msg.role, msg.isStreaming)}
              </div>
            </div>
          ))
        )}
      </div>
      
      {/* Container sticky untuk form input */}
      <div className="sticky bottom-0 mb-[10px] z-10 bg-gray-900 pb-4">
        <form onSubmit={handleSubmit} className="flex space-x-2 mt-2 bg-gray-800 p-1 rounded-4xl">
          {/* Dropdown Custom - Muncul ke atas */}
          <div ref={dropdownRef} className="relative w-28">
            <button
              type="button"
              onClick={() => !isLoading && setIsDropdownOpen(!isDropdownOpen)}
              disabled={isLoading}
              className="w-full px-3 py-2 hover:bg-gray-700 hover:cursor-pointer hover:border-gray-600 rounded-2xl focus:outline-none focus:ring-blue-500 text-sm text-white disabled:opacity-50 flex items-center justify-between"
            >
              {modelOptions.find((opt) => opt.value === selectedModel)?.label || 'Sonar'}
              <ChevronDownIcon className={`h-4 w-4 transition-transform duration-200 ${isDropdownOpen ? 'rotate-180' : ''}`} />
            </button>
            {isDropdownOpen && (
              <div className="absolute w-56 left-0 right-0 bottom-full mb-1 bg-gray-700 border border-gray-600 rounded-lg shadow-lg z-50 origin-bottom"> {/* Positioning ke atas dengan origin-bottom */}
                {modelOptions.map((option, index) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => handleModelSelect(option.value)}
                    className={`w-full text-left px-3 py-2 text-sm text-white hover:bg-gray-600 transition-colors duration-150 ${
                      index === 0 ? 'rounded-t-lg' : '' // Rounded atas untuk opsi pertama
                    } ${
                      index === modelOptions.length - 1 ? 'rounded-b-lg' : '' // Rounded bawah untuk opsi terakhir
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            )}
          </div>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ketik pesan Anda..."
            className="flex-1 px-4 py-2 bg-transparent border-0 focus:outline-none text-white placeholder-gray-400 text-sm"
            disabled={isLoading}
          />
          {isLoading ? (
            <button
              type="button"
              onClick={handleStop}
              className="p-2 text-gray-400 hover:text-red-400 rounded-r-lg disabled:opacity-50"
            >
              <XMarkIcon />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              className="p-2 text-blue-400 hover:text-blue-300 rounded-r-lg disabled:opacity-50 flex items-center"
            >
              <ChevronUpIcon />
            </button>
          )}
        </form>
        
      </div>
    </div>
  );
}