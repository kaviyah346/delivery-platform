import React from 'react';
import ChatbotDrawer from '../components/chatbot/ChatbotDrawer';

export default function ChatbotPage() {
  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="bg-gradient-to-r from-ups-brown to-ups-brown-light text-white p-6 rounded-xl shadow-sm border border-ups-brown flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="text-ups-gold font-bold text-xs uppercase tracking-wider mb-1">
            Dispatch Assistant
          </div>
          <h2 className="text-xl font-bold">Fleet & Order Support</h2>
          <p className="text-xs text-gray-300 max-w-xl mt-1 leading-relaxed">
            Ask about parcel statuses, vehicle payload capacities, active routes, and allocation recommendations.
          </p>
        </div>
      </div>

      {/* Embedded Chatbot Window */}
      <div className="h-[580px] max-w-4xl mx-auto">
        <ChatbotDrawer isOpen={true} isFloating={false} />
      </div>
    </div>
  );
}
