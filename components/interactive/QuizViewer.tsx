import React, { useState } from 'react';
import { CheckCircle2, XCircle, Award, RotateCcw, HelpCircle } from 'lucide-react';
import { InteractiveUISpec, InteractiveUIQuizQuestion } from '../../types';

interface QuizViewerProps {
  spec: InteractiveUISpec;
  theme: 'light' | 'dark';
}

export const QuizViewer: React.FC<QuizViewerProps> = ({ spec, theme }) => {
  const isDark = theme === 'dark';
  const questions: InteractiveUIQuizQuestion[] = spec.quizQuestions || [
    {
      id: 'q1',
      question: 'According to Kepler\'s First Law, what shape do planetary orbits form?',
      options: ['Perfect Circles', 'Ellipses with the star at one focus', 'Parabolas', 'Hyperbolas'],
      correctAnswerIndex: 1,
      explanation: 'Kepler\'s First Law states that planets travel along elliptical trajectories where the central star sits at one focal point.'
    },
    {
      id: 'q2',
      question: 'At what launch angle is projectile range theoretically maximized in a vacuum?',
      options: ['30 degrees', '45 degrees', '60 degrees', '90 degrees'],
      correctAnswerIndex: 1,
      explanation: 'In vacuum conditions without atmospheric drag, R = (v₀² · sin(2θ))/g, which peaks when 2θ = 90°, meaning θ = 45°.'
    },
    {
      id: 'q3',
      question: 'Which plant cell organelle is primarily responsible for photosynthesis?',
      options: ['Mitochondria', 'Chloroplast', 'Ribosome', 'Golgi Apparatus'],
      correctAnswerIndex: 1,
      explanation: 'Chloroplasts contain chlorophyll pigments and thylakoid membranes that capture light energy and produce glucose.'
    }
  ];

  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [showResults, setShowResults] = useState<boolean>(false);

  const currentQ = questions[currentIndex];
  const isAnswered = selectedAnswers[currentIndex] !== undefined;
  const selectedOption = selectedAnswers[currentIndex];
  const isCorrect = selectedOption === currentQ?.correctAnswerIndex;

  const handleSelectOption = (optIdx: number) => {
    if (isAnswered) return;
    setSelectedAnswers(prev => ({ ...prev, [currentIndex]: optIdx }));
  };

  const handleNext = () => {
    if (currentIndex < questions.length - 1) {
      setCurrentIndex(currentIndex + 1);
    } else {
      setShowResults(true);
    }
  };

  const handleReset = () => {
    setSelectedAnswers({});
    setCurrentIndex(0);
    setShowResults(false);
  };

  // Score calculation
  const totalCorrect = Object.entries(selectedAnswers).filter(
    ([qIdx, ansIdx]) => ansIdx === questions[Number(qIdx)]?.correctAnswerIndex
  ).length;

  return (
    <div className={`p-6 rounded-2xl border flex flex-col justify-between ${isDark ? 'bg-[#080a0f] border-white/10' : 'bg-slate-50 border-slate-200'}`}>
      {!showResults ? (
        <div>
          {/* Header Progress */}
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 mb-4">
            <span className="uppercase tracking-wider">Question {currentIndex + 1} of {questions.length}</span>
            <span className="font-mono tabular-nums">{Math.round(((currentIndex + 1) / questions.length) * 100)}% Completed</span>
          </div>

          {/* Question Text */}
          <h3 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white mb-6">
            {currentQ.question}
          </h3>

          {/* Options */}
          <div className="space-y-3 mb-6">
            {currentQ.options.map((opt, optIdx) => {
              const isChosen = selectedOption === optIdx;
              const isRight = optIdx === currentQ.correctAnswerIndex;

              let style = isDark
                ? 'bg-[#0d0f15] border-white/10 text-slate-200 hover:border-blue-500'
                : 'bg-white border-slate-200 text-slate-700 hover:border-blue-500';
              if (isAnswered) {
                if (isRight) {
                  style = isDark
                    ? 'bg-emerald-950/40 border-emerald-500 text-emerald-300 font-semibold'
                    : 'bg-emerald-50 border-emerald-500 text-emerald-800 font-semibold';
                } else if (isChosen) {
                  style = isDark
                    ? 'bg-rose-950/40 border-rose-500 text-rose-300 font-semibold'
                    : 'bg-rose-50 border-rose-500 text-rose-800 font-semibold';
                } else {
                  style = isDark ? 'opacity-50 border-white/10' : 'opacity-50 border-slate-200';
                }
              }

              return (
                <button
                  key={`opt-${optIdx}`}
                  onClick={() => handleSelectOption(optIdx)}
                  disabled={isAnswered}
                  className={`w-full p-4 text-left rounded-xl border transition-all flex items-center justify-between ${style}`}
                >
                  <span className="text-sm">{opt}</span>
                  {isAnswered && (
                    <span>
                      {isRight && <CheckCircle2 className="w-5 h-5 text-emerald-500" />}
                      {isChosen && !isRight && <XCircle className="w-5 h-5 text-rose-500" />}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Answer Explanation Box */}
          {isAnswered && (
            <div className={`p-4 rounded-xl border mb-6 text-xs leading-relaxed animate-in fade-in duration-300 ${
              isCorrect
                ? isDark ? 'bg-emerald-950/30 border-emerald-800 text-emerald-200' : 'bg-emerald-50/50 border-emerald-300 text-emerald-900'
                : isDark ? 'bg-[#0d0f15] border-white/10 text-slate-200' : 'bg-slate-100 border-slate-300 text-slate-800'
            }`}>
              <div className="font-bold mb-1 flex items-center gap-1.5">
                <HelpCircle className="w-4 h-4 text-blue-500" />
                <span>Explanation</span>
              </div>
              {currentQ.explanation}
            </div>
          )}

          {/* Action Row */}
          <div className="flex justify-end">
            <button
              onClick={handleNext}
              disabled={!isAnswered}
              className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white font-medium rounded-xl transition-all shadow-md active:scale-95 text-sm"
            >
              {currentIndex === questions.length - 1 ? 'View Final Results' : 'Next Question'}
            </button>
          </div>
        </div>
      ) : (
        /* Results View */
        <div className="py-8 flex flex-col items-center text-center">
          <div className="w-16 h-16 rounded-full bg-blue-600/10 border border-blue-500/30 flex items-center justify-center text-blue-500 mb-4">
            <Award className="w-8 h-8" />
          </div>
          <h3 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">Quiz Completed!</h3>
          <p className="text-sm text-slate-500 mb-6">
            You scored <strong className="text-blue-600 dark:text-blue-400 font-mono text-base">{totalCorrect}</strong> out of <strong className="font-mono text-base">{questions.length}</strong> correct.
          </p>

          <button
            onClick={handleReset}
            className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-xl flex items-center gap-2 shadow-md transition-all active:scale-95 text-sm"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Retake Knowledge Check</span>
          </button>
        </div>
      )}
    </div>
  );
};
