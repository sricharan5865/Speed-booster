
import React, { useState, useEffect, useMemo } from 'react';
import { View, StudyFile, SyllabusItem, UserRole, DoubtRequest, ActivityLog, MentorRequest, Subject } from './types';
import { INITIAL_SYLLABUS } from './constants';
import Login from './components/Login';
import Dashboard from './components/Dashboard';
import Repository from './components/Repository';
import Insights from './components/Insights';
import Tracker from './components/Tracker';
import Hero from './components/Hero';
import UploadSection from './components/UploadSection';
import AdminDashboard from './components/AdminDashboard';
import DoubtSection from './components/SeniorConnect';
import { dbRefs, subscribeToList, subscribeToValue, pushToRef, updateInRef, removeFromRef, setToRef, clearDatabase } from './services/firebase';

const App: React.FC = () => {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [userRollNumber, setUserRollNumber] = useState<string>('');
  const [userRole, setUserRole] = useState<UserRole>('Student');
  const [currentView, setCurrentView] = useState<View>('Home');
  const [manualReview, setManualReview] = useState<boolean>(true);
  const [isCloudConnected, setIsCloudConnected] = useState<boolean>(false);

  const [files, setFiles] = useState<StudyFile[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [doubts, setDoubts] = useState<DoubtRequest[]>([]);
  const [mentorRequests, setMentorRequests] = useState<MentorRequest[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [syllabus, setSyllabus] = useState<SyllabusItem[]>(INITIAL_SYLLABUS);

  useEffect(() => {
    if (isAuthenticated) {
      const unsubFiles = subscribeToList(dbRefs.files, setFiles);
      const unsubLogs = subscribeToList(dbRefs.logs, setLogs);
      const unsubDoubts = subscribeToList(dbRefs.doubts, setDoubts);
      const unsubMentors = subscribeToList(dbRefs.mentorRequests, setMentorRequests);
      const unsubSubjects = subscribeToList(dbRefs.subjects, setSubjects);

      const unsubSettings = subscribeToValue(dbRefs.settings, (data) => {
        if (data && typeof data === 'object' && 'manualReview' in data) {
          setManualReview(data.manualReview);
        }
      });

      setIsCloudConnected(true);

      return () => {
        unsubFiles();
        unsubLogs();
        unsubDoubts();
        unsubMentors();
        unsubSubjects();
        unsubSettings();
      };
    }
  }, [isAuthenticated]);

  useEffect(() => {
    const savedRoll = localStorage.getItem('uniboost_roll_number');
    const savedRole = localStorage.getItem('uniboost_user_role') as UserRole;
    if (savedRoll) {
      setUserRollNumber(savedRoll);
      setUserRole(savedRole || (savedRoll.toUpperCase().includes('ADMIN') ? 'Admin' : 'Student'));
      setIsAuthenticated(true);
    }
  }, []);

  const stats = useMemo(() => {
    const approved = files.filter(f => f.status === 'Approved');
    const downloads = approved.reduce((acc, f) => acc + (f.downloadCount || 0), 0);
    const weekly = files.filter(f => {
      const uploadDate = new Date(f.uploadDate);
      const now = new Date();
      const diff = now.getTime() - uploadDate.getTime();
      return diff < 7 * 24 * 60 * 60 * 1000;
    }).length;

    return {
      totalFiles: (approved.length).toLocaleString(),
      downloads: (downloads / 1000).toFixed(1) + 'K',
      activeUsers: (Math.floor(Math.random() * 5 + 1)).toString(),
      weeklyUploads: '+' + (weekly).toString()
    };
  }, [files]);

  const addLog = async (action: string, details?: string, downloads?: number) => {
    try {
      await pushToRef(dbRefs.logs, {
        action,
        details: details || "",
        downloads: downloads || 0,
        timestamp: new Date().toISOString()
      });
    } catch (err) {
      console.warn("Log failed:", err);
    }
  };

  const handleClearDatabase = async () => {
    if (userRole !== 'Admin') return;
    try {
      await clearDatabase();
      await addLog('System Wipe', 'All database records were cleared by admin');
      alert('Database cleared successfully.');
    } catch (err) {
      alert('Error: Permission Denied.');
    }
  };

  const handleLogin = (roll: string) => {
    const role: UserRole = roll.toUpperCase().includes('ADMIN') ? 'Admin' : 'Student';
    localStorage.setItem('uniboost_roll_number', roll);
    localStorage.setItem('uniboost_user_role', role);
    setUserRollNumber(roll);
    setUserRole(role);
    setIsAuthenticated(true);
    setCurrentView('Home');
    addLog(`System Access: ${roll}`, `Role assigned: ${role}`);
  };

  const handleLogout = () => {
    addLog(`Session Ended: ${userRollNumber}`);
    localStorage.removeItem('uniboost_roll_number');
    localStorage.removeItem('uniboost_user_role');
    setIsAuthenticated(false);
    setUserRole('Student');
    setCurrentView('Home');
  };

  const promoteToAdmin = () => {
    setUserRole('Admin');
    localStorage.setItem('uniboost_user_role', 'Admin');
    setCurrentView('Dashboard');
    addLog(`Privilege Escalation`, `User ${userRollNumber} granted Admin control`);
  };

  const deleteFile = async (id: string) => {
    const file = files.find(f => f.id === id);
    if (!file) return;

    try {
      // Robust removal using the verified Firebase ID
      await removeFromRef(dbRefs.files, id);
      await addLog(`Resource Purged`, `Asset "${file.title}" removed permanently`, file.downloadCount);
    } catch (err) {
      console.error("Delete failed:", err);
      alert("System Conflict: Could not verify asset signature for deletion.");
    }
  };

  const addSubject = async (name: string) => {
    if (userRole !== 'Admin') return;
    try {
      await pushToRef(dbRefs.subjects, { name });
      await addLog(`Subject Created`, `Admin added "${name}"`);
    } catch (err) {
      alert("Failed to add subject.");
    }
  };

  const deleteSubject = async (id: string) => {
    if (userRole !== 'Admin') return;
    try {
      await removeFromRef(dbRefs.subjects, id);
      await addLog(`Subject Deleted`, `Admin removed subject`);
    } catch (err) {
      alert("Failed to delete subject.");
    }
  };

  const approveFile = async (id: string) => {
    if (userRole !== 'Admin') return;
    const file = files.find(f => f.id === id);
    if (file) {
      try {
        await updateInRef(dbRefs.files, id, { status: 'Approved' });
        await addLog(`Resource Approved`, `Admin verified "${file.title}"`, file.downloadCount);
      } catch (err) {
        alert("Approval failed.");
      }
    }
  };

  const handleDownload = async (id: string) => {
    const file = files.find(f => f.id === id);
    if (!file) return;

    try {
      const newCount = (file.downloadCount || 0) + 1;
      await updateInRef(dbRefs.files, id, { downloadCount: newCount });
      await addLog(`Resource Accessed`, `User ${userRollNumber} downloaded "${file.title}"`, newCount);

      if (file.fileBlobData) {
        if (!file.fileBlobData.includes(',')) {
          alert("System Error: Corrupted file data.");
          return;
        }
        const base64Parts = file.fileBlobData.split(',');
        const contentType = base64Parts[0].split(':')[1].split(';')[0];
        const byteCharacters = atob(base64Parts[1]);
        const byteArrays = [];

        for (let offset = 0; offset < byteCharacters.length; offset += 512) {
          const slice = byteCharacters.slice(offset, offset + 512);
          const byteNumbers = new Array(slice.length);
          for (let i = 0; i < slice.length; i++) {
            byteNumbers[i] = slice.charCodeAt(i);
          }
          const byteArray = new Uint8Array(byteNumbers);
          byteArrays.push(byteArray);
        }

        const blob = new Blob(byteArrays, { type: contentType });
        const blobUrl = URL.createObjectURL(blob);

        const link = document.createElement('a');
        link.href = blobUrl;

        const typeExtensions: Record<string, string> = {
          'PDF': 'pdf',
          'DOC': 'docx',
          'PPT': 'pptx',
          'ZIP': 'zip',
          'IMG': 'png'
        };
        const extension = typeExtensions[file.fileType] || 'txt';
        const safeTitle = file.title.replace(/[^a-z0-9]/gi, '_').toLowerCase();
        link.setAttribute('download', `${safeTitle}.${extension}`);

        document.body.appendChild(link);
        link.click();

        setTimeout(() => {
          document.body.removeChild(link);
          URL.revokeObjectURL(blobUrl);
        }, 2000);
      } else {
        alert("System Warning: This legacy resource was uploaded without content storage.");
      }

    } catch (err) {
      console.error("Download Error:", err);
      alert("System Error: Security handshake failed for this asset.");
    }
  };

  const addFile = async (newFileData: any) => {
    if (newFileData.fileSizeBytes > 5 * 1024 * 1024) {
      alert("Security Block: File exceeds 5MB limit.");
      return;
    }
    const { fileSizeBytes, ...metadata } = newFileData;
    const file = {
      ...metadata,
      uploadDate: new Date().toISOString().split('T')[0],
      downloadCount: 0,
      uploader: userRollNumber,
      uploaderId: userRollNumber,
      status: manualReview ? 'Pending' : 'Approved'
    };
    try {
      await pushToRef(dbRefs.files, file);
      await addLog(`Incoming Upload`, `${userRollNumber} submitted "${file.title}"`, 0);
    } catch (err) {
      alert("Upload Failed: Database Permission Denied.");
    }
  };

  const addDoubt = async (subject: string, question: string) => {
    const newDoubt = {
      studentName: userRollNumber,
      subject,
      question,
      status: 'Pending',
      timestamp: new Date().toISOString()
    };
    try {
      await pushToRef(dbRefs.doubts, newDoubt);
      await addLog(`Doubt Created`, `${userRollNumber} in ${subject}`);
    } catch (err) {
      alert("Submission Failed.");
    }
  };

  const submitMentorRequest = async (expertise: string, year: string) => {
    const newRequest = {
      rollNumber: userRollNumber,
      expertise,
      year,
      status: 'Pending',
      timestamp: new Date().toISOString()
    };
    try {
      await pushToRef(dbRefs.mentorRequests, newRequest);
      await addLog(`Mentor Application`, `User ${userRollNumber} applied for ${expertise}`);
    } catch (err) {
      alert("Application Failed.");
    }
  };

  const approveMentor = async (id: string) => {
    const req = mentorRequests.find(r => r.id === id);
    if (req) {
      try {
        await updateInRef(dbRefs.mentorRequests, id, { status: 'Approved' });
        await addLog(`Mentor Approved`, `User ${req.rollNumber} is now an Official Mentor`);
      } catch (err) {
        alert("Action failed.");
      }
    }
  };

  const rejectMentor = async (id: string) => {
    const req = mentorRequests.find(r => r.id === id);
    if (req) {
      try {
        await updateInRef(dbRefs.mentorRequests, id, { status: 'Rejected' });
        await addLog(`Mentor Rejected`, `User ${req.rollNumber} application declined`);
      } catch (err) {
        alert("Action failed.");
      }
    }
  };

  if (!isAuthenticated) return <Login onLogin={handleLogin} />;

  const renderView = () => {
    switch (currentView) {
      case 'Home':
        return <Hero stats={stats} onBrowse={() => setCurrentView('Browse')} onUpload={() => setCurrentView('Upload')} />;
      case 'Browse':
        return <Repository subjects={subjects} files={files} userRole={userRole} userRoll={userRollNumber} onDelete={deleteFile} onDownload={handleDownload} />;
      case 'Upload':
        return <UploadSection subjects={subjects} onUpload={addFile} onNavigateToBrowse={() => setCurrentView('Browse')} />;
      case 'Dashboard':
        return userRole === 'Admin'
          ? <AdminDashboard
            files={files}
            logs={logs}
            subjects={subjects}
            onAddSubject={addSubject}
            onDeleteSubject={deleteSubject}
            mentorRequests={mentorRequests}
            onApproveMentor={approveMentor}
            onRejectMentor={rejectMentor}
            onDelete={deleteFile}
            onApprove={approveFile}
            manualReview={manualReview}
            onToggleReviewMode={async () => {
              try {
                const newState = !manualReview;
                await setToRef(dbRefs.settings, { manualReview: newState });
                await addLog(`Mode Change`, `Manual Review set to ${newState ? 'ON' : 'OFF'}`);
              } catch (err) {
                alert("Toggle failed.");
              }
            }}
            onClearAll={handleClearDatabase}
          />
          : <Dashboard
            syllabus={syllabus}
            onNavigate={setCurrentView}
            notesCount={files.filter(f => f.status === 'Approved').length}
            doubtsCount={doubts.length}
            rollNumber={userRollNumber}
            onPromoteToAdmin={promoteToAdmin}
          />;
      case 'Insights':
        return <Insights />;
      case 'Tracker':
        return <Tracker syllabus={syllabus} onToggle={(id) => setSyllabus(s => s.map(i => i.id === id ? { ...i, completed: !i.completed } : i))} />;
      case 'Doubts':
        return <DoubtSection
          doubts={doubts}
          mentorRequests={mentorRequests}
          onAddDoubt={addDoubt}
          onRegisterMentor={submitMentorRequest}
          userRoll={userRollNumber}
        />;
      default:
        return <Hero stats={stats} onBrowse={() => setCurrentView('Browse')} onUpload={() => setCurrentView('Upload')} />;
    }
  };

  return (
    <div className="min-h-screen flex flex-col font-['Inter']">
      <div className="text-slate-500 text-[10px] py-1 text-center font-bold tracking-widest z-[110] absolute w-full pointer-events-none">
        By 2520090137 (Sri Charan), 2520030561 (Prem) ,2520080060 (Sohan)
      </div>

      <nav className="sticky top-0 z-[100] px-8 py-5 flex items-center justify-between border-b border-white/5 bg-slate-950/60 backdrop-blur-xl">
        <div className="flex items-center gap-2 cursor-pointer group shrink-0" onClick={() => setCurrentView('Home')}>
          <div className="w-9 h-9 bg-indigo-600 rounded-lg flex items-center justify-center shadow-lg shadow-indigo-500/20 group-hover:scale-105 transition-transform">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-white">
              <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path>
              <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path>
            </svg>
          </div>
          <span className="text-xl font-bold tracking-tight text-white">StudyTogether</span>
        </div>

        <div className="hidden lg:flex items-center gap-10 absolute left-1/2 -translate-x-1/2">
          {[
            { name: 'Home', view: 'Home', icon: '🏠' },
            { name: 'Browse Materials', view: 'Browse', icon: '🔍' },
            { name: 'Upload', view: 'Upload', icon: '📤' },
            { name: 'Dashboard', view: 'Dashboard', icon: '📊' }
          ].map((item) => (
            <button
              key={item.view}
              onClick={() => setCurrentView(item.view as View)}
              className={`text-[13px] font-semibold flex items-center gap-2 transition-all ${currentView === item.view ? 'text-white' : 'text-slate-400 hover:text-white'
                }`}
            >
              <span className="opacity-70 text-[10px]">{item.icon}</span>
              {item.name}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-6">
          {/* Auth buttons removed as requested */}
        </div>
      </nav>

      <main className="flex-1 max-w-7xl mx-auto w-full px-6 py-4">
        {renderView()}
      </main>

      <footer className="border-t border-white/5 py-12 mt-auto">
        <div className="max-w-7xl mx-auto px-6 text-center">
          <p className="text-indigo-400 text-xs font-black tracking-[0.2em] uppercase">
            By 2520090137 (Sri Charan), 2520030561 (Prem) ,2520080060 (Sohan)
          </p>
        </div>
      </footer>
    </div>
  );
};

export default App;
