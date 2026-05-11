'use client';

import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface MarkdownMessageProps {
  text: string;
}

export function MarkdownMessage({ text }: MarkdownMessageProps) {
  return (
    <div className="text-sm leading-relaxed">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: (p) => <h3 className="mt-3 mb-2 text-base font-semibold" {...p} />,
          h2: (p) => <h3 className="mt-3 mb-2 text-base font-semibold" {...p} />,
          h3: (p) => <h3 className="mt-3 mb-2 text-sm font-semibold" {...p} />,
          h4: (p) => <h4 className="mt-2 mb-1 text-sm font-semibold" {...p} />,
          p: (p) => <p className="mb-2 last:mb-0" {...p} />,
          ul: (p) => <ul className="mb-2 ml-4 list-disc space-y-1" {...p} />,
          ol: (p) => <ol className="mb-2 ml-4 list-decimal space-y-1" {...p} />,
          li: (p) => <li {...p} />,
          strong: (p) => <strong className="font-semibold" {...p} />,
          em: (p) => <em className="italic" {...p} />,
          code: ({ className, children, ...props }) => {
            const isBlock = (className ?? '').startsWith('language-');
            if (isBlock) {
              return (
                <code className="block" {...props}>
                  {children}
                </code>
              );
            }
            return (
              <code className="bg-muted rounded px-1 py-0.5 font-mono text-xs" {...props}>
                {children}
              </code>
            );
          },
          pre: (p) => (
            <pre
              className="bg-muted my-2 overflow-x-auto rounded-md p-2 font-mono text-xs"
              {...p}
            />
          ),
          table: (p) => (
            <div className="my-2 overflow-x-auto">
              <table className="w-full border-collapse text-xs" {...p} />
            </div>
          ),
          thead: (p) => <thead className="bg-muted" {...p} />,
          th: (p) => <th className="border px-2 py-1 text-left font-medium" {...p} />,
          td: (p) => <td className="border px-2 py-1" {...p} />,
          hr: () => <hr className="my-3 border-t" />,
          a: (p) => (
            <a className="text-primary underline" target="_blank" rel="noreferrer" {...p} />
          ),
          blockquote: (p) => (
            <blockquote className="text-muted-foreground my-2 border-l-2 pl-3 italic" {...p} />
          ),
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}
