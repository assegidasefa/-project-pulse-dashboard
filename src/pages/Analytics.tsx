import React, { useEffect, useState } from 'react';
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend } from 'chart.js';
import { Bar } from 'react-chartjs-2';

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend);

interface Project {
  id: number;
  name: string;
  priority: 'High' | 'Medium' | 'Low';
  team: number | string; 
}

interface ReassignmentSuggestion {
  projectId: number;
  projectName: string;
  from: string;
  to: string;
  reasoning: string;
}

const PRIORITY_WEIGHTS: Record<string, number> = {
  High: 3,
  Medium: 2,
  Low: 1,
};

const calculateWorkloads = (projects: Project[]): Map<string, number> => {
  const workloads = new Map<string, number>();
  projects.forEach(project => {
    const weight = PRIORITY_WEIGHTS[project.priority] || 0;
    const teamKey = `Member ${project.team}`; 
    const currentWorkload = workloads.get(teamKey) || 0; 
    workloads.set(teamKey, currentWorkload + weight);
  });
  return workloads;
};

const calculateStandardDeviation = (workloads: number[]): number => {
  if (workloads.length <= 1) return 0;
  const mean = workloads.reduce((sum, value) => sum + value, 0) / workloads.length;
  const variance = workloads.reduce((sum, value) => sum + Math.pow(value - mean, 2), 0) / workloads.length; 
  return Math.sqrt(variance);
};

const suggestReassignments = (projects: Project[], workloads: Map<string, number>, stdDev: number): ReassignmentSuggestion[] => {
  if (stdDev <= 2.0 || workloads.size < 2) return [];

  const coreSuggestions: ReassignmentSuggestion[] = [];
  const sortedMmbrs = Array.from(workloads.entries()).sort((a, b) => b[1] - a[1]);
  
  const highlyloadedMemberKey = sortedMmbrs[0][0]; 
  const underutilizedMemberKey = sortedMmbrs[sortedMmbrs.length - 1][0]; // low loaaded
  
  const highlyloadedId = highlyloadedMemberKey.replace('Member ', '');
  const underutilizedId = underutilizedMemberKey.replace('Member ', '');


  
  const projectToMove = projects
    .filter(p => String(p.team) === highlyloadedId)
    .sort((a, b) => PRIORITY_WEIGHTS[b.priority] - PRIORITY_WEIGHTS[a.priority])[0]; //desc

  if (projectToMove) {
    coreSuggestions.push({
      projectId: projectToMove.id,
      projectName: projectToMove.name,
      from: highlyloadedMemberKey,
      to: underutilizedMemberKey,
      reasoning: `High imbalance detected (Std Dev: ${stdDev.toFixed(2)}). Moving "${projectToMove.name}" (${projectToMove.priority}) will help normalize the team distribution.`,
    });
  }
  
  return coreSuggestions;
};

const Analytics: React.FC = () => {
  const [projects, setProjects] = useState<Project[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const fetchProjects = async () => {
    try {
      const response = await fetch('http://localhost:3001/api/projects'); 
      if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
      const data: Project[] = await response.json();
      setProjects(data);
    } catch (err) {
      console.error("Fetch error:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { fetchProjects(); }, []);

  const workloadsMap = calculateWorkloads(projects);
  const workloadsArray = Array.from(workloadsMap.values());
  const meanWorkload = workloadsArray.length ? workloadsArray.reduce((a, b) => a + b, 0) / workloadsArray.length : 0;
  const stdDev = calculateStandardDeviation(workloadsArray);
  const isImbalanced = stdDev > 2.0;
  const suggestions = suggestReassignments(projects, workloadsMap, stdDev);

  const chartData = {
    labels: Array.from(workloadsMap.keys()),
    datasets: [{
      label: 'Workload Points',
      data: workloadsArray,
      backgroundColor: workloadsArray.map(score => {
        if (score > meanWorkload + 1.5) return '#ef4444'; // Red---Overloaded
        if (score > meanWorkload) return '#facc15';     // Yellow-Busy
        return '#22c55e';                               // Greeen-Balanced
      }),
    }],
  };

  if (isLoading) return <div className="p-10 text-center">Loading Project Data...</div>;

  return (
    <div className="p-6 max-w-4xl mx-auto bg-gray-50 min-h-screen">
      <h1 className="text-3xl font-bold mb-6 text-gray-800">Workload Analytics Dashboard</h1>
      
      <div className={`p-4 mb-6 rounded-lg text-white shadow-lg transition-all ${isImbalanced ? 'bg-red-600' : 'bg-green-600'}`}>
        <div className="font-bold text-lg">
          Status: {isImbalanced ? 'Imbalanced Distribution' : 'Balanced Team'}
        </div>
        <div className="text-sm opacity-90">Standard Deviation: {stdDev.toFixed(2)} (Threshold: 2.0)</div>
      </div>

      <div className="grid grid-cols-1 gap-6">
        <div className="bg-white p-6 rounded-xl shadow-md">
          <h2 className="text-xl font-semibold mb-4">Workload Distribution</h2>
          <Bar 
            data={chartData} 
            options={{
              responsive: true,
              plugins: { legend: { display: false } },
              scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } }
            }} 
          />
        </div>

        <div className="bg-white p-6 rounded-xl shadow-md">
          <h2 className="text-xl font-semibold mb-4 text-blue-800">Suggested Optimization</h2>
          {suggestions.length > 0 ? (
            <div className="space-y-4">
              {suggestions.map((s, index) => (
                <div key={index} className="p-4 border-l-4 border-blue-500 bg-blue-50 rounded-r-md">
                  <div className="font-bold text-blue-900">
                    Action: Reassign "{s.projectName}"
                  </div>
                  <div className="text-gray-700 mt-1">
                    Transfer from <span className="font-semibold">{s.from}</span> → <span className="font-semibold text-green-700">{s.to}</span>
                  </div>
                  <p className="mt-2 text-sm text-gray-600 italic"><strong>Reasoning:</strong> {s.reasoning}</p>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-4 text-gray-500 italic">
                No reassignments necessary.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Analytics;
