import { useState } from 'react';
import { MessageSquarePlus, X, Send } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { feedbackService } from '@/lib/firebase/feedback';
import type { FeedbackType } from '@/lib/firebase/types';

const feedbackTypes: { value: FeedbackType; label: string }[] = [
  { value: 'bug', label: 'Bug Report' },
  { value: 'feature', label: 'Feature Request' },
  { value: 'question', label: 'Question' },
  { value: 'other', label: 'Other' },
];

export default function FeedbackButton() {
  const { user } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [type, setType] = useState<FeedbackType>('bug');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  if (!user) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) return;

    setSubmitting(true);
    try {
      await feedbackService.create({ type, title: title.trim(), description: description.trim() }, user.id, user.name);
      setSubmitted(true);
      setTimeout(() => {
        setIsOpen(false);
        setSubmitted(false);
        setTitle('');
        setDescription('');
        setType('bug');
      }, 2000);
    } catch (err) {
      console.error('Failed to submit feedback:', err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      {/* Floating button */}
      <button
        onClick={() => setIsOpen(true)}
        className="fixed bottom-6 right-6 w-12 h-12 bg-blaze-blue hover:bg-blaze-blue-light text-white rounded-full shadow-lg hover:shadow-xl flex items-center justify-center transition-all duration-200 z-40"
        title="Send Feedback"
      >
        <MessageSquarePlus className="w-5 h-5" />
      </button>

      {/* Modal */}
      {isOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-blaze-surface rounded-xl border border-blaze-border shadow-xl w-full max-w-md">
            <div className="flex items-center justify-between px-6 py-4 border-b border-blaze-border">
              <h2 className="text-lg font-semibold text-blaze-text">Send Feedback</h2>
              <button
                onClick={() => setIsOpen(false)}
                className="p-1 text-blaze-text-muted hover:text-blaze-text rounded transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {submitted ? (
              <div className="py-12 text-center">
                <div className="w-14 h-14 bg-blaze-green/15 rounded-full flex items-center justify-center mx-auto mb-3">
                  <Send className="w-6 h-6 text-blaze-green" />
                </div>
                <p className="text-blaze-text font-medium">Thanks for your feedback!</p>
                <p className="text-sm text-blaze-text-secondary mt-1">We'll review it soon.</p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="p-6 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Type</label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as FeedbackType)}
                    className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
                  >
                    {feedbackTypes.map((t) => (
                      <option key={t.value} value={t.value}>{t.label}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Title</label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Brief summary..."
                    maxLength={100}
                    className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text placeholder-blaze-text-muted focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Description</label>
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Tell us more..."
                    rows={4}
                    className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text placeholder-blaze-text-muted focus:ring-2 focus:ring-blaze-blue focus:border-transparent resize-none"
                  />
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    className="flex-1 py-2 px-4 border border-blaze-border text-blaze-text-secondary rounded-lg hover:bg-blaze-surface-light transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || !title.trim() || !description.trim()}
                    className="flex-1 py-2 px-4 bg-blaze-blue text-white font-medium rounded-lg hover:bg-blaze-blue-light disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
                  >
                    {submitting ? (
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    Submit
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
